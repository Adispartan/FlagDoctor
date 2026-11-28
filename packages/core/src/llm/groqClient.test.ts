import { describe, expect, it } from 'vitest';
import type { AnalysisContext } from './buildAnalysisContext.js';
import { GroqAdapterError } from './errors.js';
import { GroqClient, readGroqApiKeyFromEnv } from './groqClient.js';

const context: AnalysisContext = {
  project: 'demo',
  environment: 'Production',
  repository: null,
  scanStatus: 'completed',
  coverage: { scannedFiles: 4, skippedFiles: 0, diagnostics: 0 },
  flags: [
    {
      flagName: 'legacy_banner',
      status: 'archived',
      files: ['src/ui.ts'],
      classes: [],
      functions: ['renderBanner'],
      siteCount: 3,
      sites: [],
      exampleCallers: [{ className: null, functionName: 'handleRequest', layer: 'controller' }],
      exampleCallees: [],
      exampleFlow: [],
      relatedByName: [],
    },
  ],
  findings: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function groqResponse(content: unknown): Response {
  return jsonResponse({ choices: [{ message: { content: JSON.stringify(content) } }] });
}

describe('readGroqApiKeyFromEnv', () => {
  it('throws a configuration error when GROQ_API_KEY is missing', () => {
    expect(() => readGroqApiKeyFromEnv({})).toThrow(GroqAdapterError);
  });

  it('reads and trims the key', () => {
    expect(readGroqApiKeyFromEnv({ GROQ_API_KEY: ' secret-key ' })).toBe('secret-key');
  });
});

describe('GroqClient.analyze', () => {
  it('posts the compiled context and maps findings with origin llm', async () => {
    let capturedBody: unknown;
    const client = new GroqClient({
      apiKey: 'test-key',
      fetchImpl: async (_url, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return groqResponse({
          summary: 'Legacy banner flag looks archived but still wired up.',
          findings: [
            {
              flagName: 'legacy_banner',
              filePath: 'src/ui.ts',
              severity: 'warning',
              message: 'Flag is archived but referenced from 3 call sites.',
              suggestion: 'Remove the dead branch or restore the flag.',
            },
          ],
        });
      },
    });

    const result = await client.analyze(context);

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      ruleId: 'FDLLM',
      origin: 'llm',
      confidence: 'low',
      severity: 'warning',
      flagName: 'legacy_banner',
      environment: 'Production',
    });
    expect(result.summary).toContain('Legacy banner');
    expect((capturedBody as { messages: Array<{ content: string }> }).messages[1]?.content).toBe(
      JSON.stringify(context),
    );
  });

  it('redacts the API key from an HTTP error message', async () => {
    const client = new GroqClient({
      apiKey: 'super-secret',
      fetchImpl: async () => jsonResponse({ error: { message: 'bad super-secret token' } }, 401),
    });

    await expect(client.analyze(context)).rejects.toMatchObject({
      kind: 'authentication',
    });
    try {
      await client.analyze(context);
    } catch (error) {
      expect((error as Error).message).not.toContain('super-secret');
    }
  });

  it('rejects a response that does not match the expected JSON shape', async () => {
    const client = new GroqClient({
      apiKey: 'test-key',
      fetchImpl: async () => groqResponse({ findings: 'not-an-array' }),
    });

    await expect(client.analyze(context)).rejects.toMatchObject({ kind: 'invalid_response' });
  });
});
