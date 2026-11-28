import { createHash } from 'node:crypto';
import type { Finding } from '@flagdoctor/shared-types';
import type { FetchLike } from '../flagsmith/client.js';
import { errorMessage, redact } from '../flagsmith/errors.js';
import type { AnalysisContext } from './buildAnalysisContext.js';
import { GroqAdapterError } from './errors.js';
import { ANALYSIS_SYSTEM_PROMPT, buildUserMessage } from './prompt.js';
import { llmAnalysisResponseSchema, type LlmAnalysisResponse } from './schema.js';

export const DEFAULT_GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';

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
      'GROQ_API_KEY is required for `flagdoctor analyze`. Set it in your environment or .env file.',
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
    severity: finding.severity,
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
  const detail = redact(body.slice(0, 200), [apiKey]);
  const message = `Groq API returned HTTP ${status}${detail ? `: ${detail}` : ''}`;
  if (status === 401 || status === 403) return new GroqAdapterError('authentication', message, status);
  if (status === 429) return new GroqAdapterError('rate_limited', message, status);
  if (status >= 500) return new GroqAdapterError('server', message, status);
  return new GroqAdapterError('invalid_response', message, status);
}

/** Minimal client for Groq's OpenAI-compatible chat completions endpoint. */
export class GroqClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: GroqClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model ?? DEFAULT_GROQ_MODEL;
    this.baseUrl = (options.baseUrl ?? DEFAULT_GROQ_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  /** Sends the compiled context to Groq and returns the mapped misconfiguration findings. */
  async analyze(context: AnalysisContext): Promise<GroqAnalysisResult> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          response_format: { type: 'json_object' },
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
      parsedContent = JSON.parse(content);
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
