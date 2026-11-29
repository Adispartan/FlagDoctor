import { createHash } from 'node:crypto';
import type { Finding } from '@flagdoctor/shared-types';
import type { FetchLike } from '../flagsmith/client.js';
import { errorMessage, redact } from '../flagsmith/errors.js';
import type { AnalysisContext } from './buildAnalysisContext.js';
import { GroqAdapterError } from './errors.js';
import { ANALYSIS_SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import { llmAnalysisResponseSchema, type LlmAnalysisResponse } from './schema.js';

export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
/** A Qwen model hosted by Groq. Override with GROQ_MODEL / --model. */
export const DEFAULT_GROQ_MODEL = 'qwen/qwen3.8-27b';

export interface GroqClientOptions {
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: FetchLike;
}

export interface GroqAnalysisResult {
  readonly summary: string;
  readonly findings: Finding[];
  readonly model: string;
}

/** Read the Groq API key from the environment. Never read from a config file. */
export function readGroqApiKeyFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.GROQ_API_KEY?.trim() ?? '';
  if (key === '') {
    throw new GroqAdapterError(
      'configuration',
      'GROQ_API_KEY is required for AI analysis. Set it in your environment or .env file.',
    );
  }
  return key;
}

function findingId(flagName: string | null, filePath: string | null, message: string): string {
  const material = ['FDLLM', flagName ?? '', filePath ?? '', message].join('|');
  return `fd-${createHash('sha256').update(material).digest('hex').slice(0, 12)}`;
}

function toFindings(response: LlmAnalysisResponse, environment: string): Finding[] {
  return response.findings.map((finding) => ({
    id: findingId(finding.flagName, finding.filePath, finding.message),
    ruleId: 'FDLLM',
    // AI findings are low-confidence by definition and must never fail a build, so "error" is capped.
    severity: finding.severity === 'error' ? 'warning' : finding.severity,
    confidence: 'low',
    flagName: finding.flagName,
    environment,
    repository: null,
    filePath: finding.filePath,
    line: null,
    column: null,
    message: finding.message,
    suggestion: finding.suggestion,
    origin: 'llm',
  }));
}

function statusError(status: number, body: string, apiKey: string): GroqAdapterError {
  const detail = redact(body.slice(0, 300), [apiKey]);
  const message = `Groq API returned HTTP ${status}${detail ? `: ${detail}` : ''}`;
  if (status === 401 || status === 403) {
    return new GroqAdapterError('authentication', message, status);
  }
  if (status === 429) return new GroqAdapterError('rate_limited', message, status);
  if (status >= 500) return new GroqAdapterError('server', message, status);
  return new GroqAdapterError('invalid_response', message, status);
}

/** Qwen3 "thinks" before answering; those blocks are not part of the JSON answer. */
export function stripReasoning(content: string): string {
  return content
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .trim();
}

/** Models sometimes wrap JSON in prose or code fences; take the outermost object. */
export function extractJsonObject(content: string): unknown {
  const cleaned = stripReasoning(content)
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('no JSON object found');
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

interface RequestFeatures {
  /** Ask the provider for JSON mode. */
  json: boolean;
  /** Hide Qwen3's reasoning so it cannot break the JSON answer. */
  hideReasoning: boolean;
}

/** Minimal client for Groq's OpenAI-compatible chat completions endpoint. */
export class GroqClient {
  private readonly apiKey: string;
  private model: string;
  /** True when the caller named a model; we never swap a model the user chose. */
  private readonly explicitModel: boolean;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: GroqClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? DEFAULT_GROQ_MODEL;
    this.explicitModel = options.model !== undefined;
    this.baseUrl = (options.baseUrl ?? DEFAULT_GROQ_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 90_000;
    // Bound wrapper: Workers throw "Illegal invocation" if fetch is called as a method of another object.
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  private async send(context: AnalysisContext, features: RequestFeatures): Promise<Response> {
    try {
      return await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          // Bounds the answer so request + answer stay inside the per-minute token limit.
          max_completion_tokens: 3500,
          ...(features.json ? { response_format: { type: 'json_object' } } : {}),
          ...(features.hideReasoning ? { reasoning_format: 'hidden' } : {}),
          messages: [
            { role: 'system', content: ANALYSIS_SYSTEM_PROMPT },
            { role: 'user', content: buildUserMessage(context) },
          ],
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new GroqAdapterError('timeout', 'Groq request timed out');
      }
      throw new GroqAdapterError(
        'network',
        redact(`Groq request failed: ${errorMessage(error)}`, [this.apiKey]),
      );
    }
  }

  /**
   * Groq retires and renames models often. When the built-in default is gone, pick another
   * Qwen model the key can use instead of failing; returns whether the model changed.
   */
  private async fallbackToAvailableQwen(): Promise<boolean> {
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) return false;
      const payload = (await response.json()) as { data?: Array<{ id?: unknown }> };
      const candidates = (payload.data ?? [])
        .map((model) => model.id)
        .filter((id): id is string => typeof id === 'string' && /^qwen/i.test(id) && id !== this.model)
        .sort()
        .reverse();
      const chosen = candidates[0];
      if (!chosen) return false;
      this.model = chosen;
      return true;
    } catch {
      return false;
    }
  }

  /** Sends the compiled context to Groq and returns the mapped misconfiguration findings. */
  async analyze(context: AnalysisContext): Promise<GroqAnalysisResult> {
    const features: RequestFeatures = {
      json: true,
      hideReasoning: /qwen3|qwq|deepseek-r1/i.test(this.model),
    };

    // If the model rejects an optional parameter, drop it and try again (at most twice).
    let response = await this.send(context, features);
    if (response.status === 404 && !this.explicitModel) {
      const body = await response
        .clone()
        .text()
        .catch(() => '');
      if (/model_not_found|does not exist/i.test(body) && (await this.fallbackToAvailableQwen())) {
        features.hideReasoning = /qwen3|qwq|deepseek-r1/i.test(this.model);
        response = await this.send(context, features);
      }
    }
    for (let attempt = 0; attempt < 2 && response.status === 400; attempt += 1) {
      const body = await response
        .clone()
        .text()
        .catch(() => '');
      if (features.hideReasoning && /reasoning/i.test(body)) features.hideReasoning = false;
      else if (features.json && /response_format|json/i.test(body)) features.json = false;
      else break;
      response = await this.send(context, features);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw statusError(response.status, body, this.apiKey);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new GroqAdapterError('invalid_response', 'Groq response was not valid JSON');
    }

    const content = extractMessageContent(payload);
    if (content === null) {
      throw new GroqAdapterError('invalid_response', 'Groq response had no message content');
    }

    let parsedContent: unknown;
    try {
      parsedContent = extractJsonObject(content);
    } catch {
      throw new GroqAdapterError('invalid_response', 'Groq message content was not valid JSON');
    }

    const result = llmAnalysisResponseSchema.safeParse(parsedContent);
    if (!result.success) {
      throw new GroqAdapterError(
        'invalid_response',
        'Groq message content did not match the expected analysis shape',
      );
    }

    return {
      summary: result.data.summary,
      findings: toFindings(result.data, context.environment),
      model: this.model,
    };
  }
}

function extractMessageContent(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: unknown }).message;
  if (typeof message !== 'object' || message === null) return null;
  const content = (message as { content?: unknown }).content;
  return typeof content === 'string' ? content : null;
}
