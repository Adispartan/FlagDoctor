import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import { analyzeReport } from './analyzeReport.js';
import type { AnalysisContext } from './buildAnalysisContext.js';
import { DEFAULT_GROQ_MODEL, extractJsonObject, GroqClient, stripReasoning } from './groqClient.js';

const context: AnalysisContext = {
  project: 'demo',
  environment: 'production',
  repository: null,
  scanStatus: 'completed',
  coverage: { scannedFiles: 3, skippedFiles: 0, diagnostics: 0 },
  flags: [],
  findings: [],
};

function chat(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

const answer = JSON.stringify({
  summary: 'Two flags look unwired.',
  findings: [
    { flagName: 'a', filePath: null, severity: 'error', message: 'Dead flag a.', suggestion: 'Wire it.' },
    { flagName: 'b', filePath: 'src/b.ts', severity: 'info', message: 'Odd flag b.', suggestion: null },
  ],
});

describe('Qwen3 on Groq', () => {
  it('defaults to a Qwen model', () => {
    expect(DEFAULT_GROQ_MODEL).toMatch(/^qwen\//);
  });

  it('asks for JSON mode and hides reasoning for Qwen3', async () => {
    let body: Record<string, unknown> = {};
    const client = new GroqClient({
      apiKey: 'k',
      fetchImpl: async (_url, init) => {
        body = JSON.parse(String(init?.body));
        return chat(answer);
      },
    });
    const result = await client.analyze(context);
    expect(body).toMatchObject({
      model: DEFAULT_GROQ_MODEL,
      response_format: { type: 'json_object' },
      reasoning_format: 'hidden',
    });
    expect(result.model).toBe(DEFAULT_GROQ_MODEL);
  });

  it('does not send reasoning_format to models that do not reason', async () => {
    let body: Record<string, unknown> = {};
    const client = new GroqClient({
      apiKey: 'k',
      model: 'llama-3.3-70b-versatile',
      fetchImpl: async (_url, init) => {
        body = JSON.parse(String(init?.body));
        return chat(answer);
      },
    });
    await client.analyze(context);
    expect(body).not.toHaveProperty('reasoning_format');
  });

  it('survives reasoning blocks and code fences around the JSON', async () => {
    const wrapped = `<think>The user wants JSON {not this}</think>\n\`\`\`json\n${answer}\n\`\`\``;
    const client = new GroqClient({ apiKey: 'k', fetchImpl: async () => chat(wrapped) });
    const result = await client.analyze(context);
    expect(result.findings).toHaveLength(2);
    expect(result.summary).toBe('Two flags look unwired.');
  });

  it('never lets an AI finding be an error, so it cannot fail a build', async () => {
    const client = new GroqClient({ apiKey: 'k', fetchImpl: async () => chat(answer) });
    const result = await client.analyze(context);
    expect(result.findings.map((finding) => finding.severity)).toEqual(['warning', 'info']);
    expect(result.findings.every((finding) => finding.confidence === 'low' && finding.origin === 'llm')).toBe(true);
  });

  it('retries without a parameter the model rejects', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const client = new GroqClient({
      apiKey: 'k',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        bodies.push(body);
        if ('reasoning_format' in body) {
          return new Response('{"error":{"message":"reasoning_format is not supported"}}', { status: 400 });
        }
        return chat(answer);
      },
    });
    const result = await client.analyze(context);
    expect(result.findings).toHaveLength(2);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).not.toHaveProperty('reasoning_format');
  });

  it('switches to an available Qwen model when the default has been retired', async () => {
    const used: string[] = [];
    const client = new GroqClient({
      apiKey: 'k',
      fetchImpl: async (url, init) => {
        if (String(url).endsWith('/models')) {
          return new Response(
            JSON.stringify({ data: [{ id: 'whisper-large-v3' }, { id: 'qwen/qwen9-1b' }, { id: 'qwen/qwen9-70b' }] }),
            { status: 200 },
          );
        }
        const model = (JSON.parse(String(init?.body)) as { model: string }).model;
        used.push(model);
        return model === DEFAULT_GROQ_MODEL
          ? new Response('{"error":{"code":"model_not_found","message":"does not exist"}}', { status: 404 })
          : chat(answer);
      },
    });
    const result = await client.analyze(context);
    expect(used).toEqual([DEFAULT_GROQ_MODEL, 'qwen/qwen9-70b']);
    expect(result.model).toBe('qwen/qwen9-70b');
  });

  it('never swaps a model the user chose explicitly', async () => {
    let modelsListed = false;
    const client = new GroqClient({
      apiKey: 'k',
      model: 'my/chosen-model',
      fetchImpl: async (url) => {
        if (String(url).endsWith('/models')) modelsListed = true;
        return new Response('{"error":{"code":"model_not_found","message":"does not exist"}}', { status: 404 });
      },
    });
    await expect(client.analyze(context)).rejects.toThrow('HTTP 404');
    expect(modelsListed).toBe(false);
  });

  it('gives up with a clear error on other 400s and never leaks the key', async () => {
    const client = new GroqClient({
      apiKey: 'secret-key',
      fetchImpl: async () => new Response('model secret-key not found', { status: 400 }),
    });
    const error = await client.analyze(context).catch((caught: Error) => caught);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('HTTP 400');
    expect((error as Error).message).not.toContain('secret-key');
  });
});

describe('response cleaning', () => {
  it('strips closed and unterminated think blocks', () => {
    expect(stripReasoning('<think>a</think>{"x":1}')).toBe('{"x":1}');
    expect(stripReasoning('{"x":1}<think>cut off')).toBe('{"x":1}');
  });

  it('extracts the outermost JSON object from prose', () => {
    expect(extractJsonObject('Sure! {"a": {"b": 2}} Hope that helps.')).toEqual({ a: { b: 2 } });
    expect(() => extractJsonObject('no json here')).toThrow();
  });
});

describe('analyzeReport', () => {
  const finding = (id: string, origin: Finding['origin'], severity: Finding['severity']): Finding => ({
    id,
    ruleId: origin === 'llm' ? 'FDLLM' : 'FD001',
    severity,
    confidence: origin === 'llm' ? 'low' : 'high',
    flagName: 'x',
    environment: 'production',
    repository: null,
    filePath: null,
    line: null,
    column: null,
    message: id,
    suggestion: null,
    origin,
  });

  const report: ScanReport = {
    schemaVersion: 1,
    status: 'completed',
    project: { id: 1, name: 'demo' },
    environment: 'production',
    fetchedAt: null,
    repository: null,
    commit: null,
    summary: { errors: 1, warnings: 1, info: 0, total: 2, scannedFiles: 2, skippedFiles: 0 },
    findings: [finding('fd-det', 'ast', 'error'), finding('fd-old-ai', 'llm', 'warning')],
    diagnostics: [],
    error: null,
    dependencies: [],
  };

  it('replaces an earlier AI pass, merges new findings and records the analysis', async () => {
    const client = {
      analyze: async () => ({
        summary: 'All good.',
        model: 'qwen/test',
        findings: [finding('fd-new-ai', 'llm', 'info'), finding('fd-det', 'llm', 'info')],
      }),
    };
    const result = await analyzeReport(report, client, () => new Date('2026-11-28T10:00:00.000Z'));

    expect(result.report.findings.map((item) => item.id)).toEqual(['fd-det', 'fd-new-ai']);
    expect(result.report.findings[0]?.origin).toBe('ast');
    expect(result.report.summary).toMatchObject({ errors: 1, warnings: 0, info: 1, total: 2 });
    expect(result.report.analysis).toEqual({
      provider: 'groq',
      model: 'qwen/test',
      summary: 'All good.',
      analyzedAt: '2026-11-28T10:00:00.000Z',
    });
    expect(result.aiFindings).toHaveLength(1);
    expect(report.findings).toHaveLength(2);
  });

  it('keeps the deterministic exit signal untouched by AI output', async () => {
    const client = { analyze: async () => ({ summary: '', model: 'm', findings: [finding('fd-ai', 'llm', 'warning')] }) };
    const result = await analyzeReport({ ...report, findings: [], summary: { ...report.summary, errors: 0, warnings: 0, total: 0 } }, client);
    expect(result.report.summary.errors).toBe(0);
  });
});
