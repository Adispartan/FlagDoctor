import { describe, expect, it } from 'vitest';
import {
  runDiagnosticScan,
  type FetchLike,
  type FlagdoctorConfig,
  type SourceProvider,
} from '@flagdoctor/core';

const config: FlagdoctorConfig = {
  version: 1,
  repository: { root: '.', include: [], exclude: [] },
  flagsmith: {
    baseUrl: 'https://flagsmith.example/api/v1',
    project: 42,
    environment: 'Production',
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeFetch(failStatus?: number): FetchLike {
  const responses: Record<string, unknown> = {
    '/api/v1/projects/': [{ id: 42, name: 'demo', organisation: 1 }],
    '/api/v1/environments/': {
      count: 1,
      next: null,
      previous: null,
      results: [{ id: 11, name: 'Production', api_key: 'env_key', project: 42 }],
    },
    '/api/v1/projects/42/features/': { count: 0, next: null, previous: null, results: [] },
    '/api/v1/environments/env_key/featurestates/': {
      count: 0,
      next: null,
      previous: null,
      results: [],
    },
  };
  return async (input) => {
    if (failStatus !== undefined) return jsonResponse({ detail: 'denied' }, failStatus);
    const url = new URL(String(input));
    if (
      url.pathname === '/api/v1/environments/' &&
      url.searchParams.get('project') !== '42'
    ) {
      return jsonResponse({ detail: 'Invalid or missing value for project parameter.' }, 400);
    }
    const body = responses[url.pathname];
    return body === undefined ? jsonResponse({ detail: 'Not found' }, 404) : jsonResponse(body);
  };
}

function providerWith(
  files: Array<{ path: string; content?: string; error?: string }>,
): SourceProvider {
  return {
    rootPath: '/virtual',
    listFiles: async () =>
      files.map((file) => ({
        relativePath: file.path,
        sizeBytes: file.content?.length ?? 0,
        extension: file.path.slice(file.path.lastIndexOf('.')),
        modifiedAt: null,
      })),
    readFile: async (relativePath: string) => {
      const file = files.find((candidate) => candidate.path === relativePath);
      if (!file || file.error) throw new Error(file?.error ?? 'missing file');
      return file.content ?? '';
    },
  };
}

const baseOptions = {
  config,
  token: 'unit-test-token',
  environment: 'production',
  environmentKey: 'Production',
};

describe('runDiagnosticScan status', () => {
  it('reports completed for a clean source scan', async () => {
    const report = await runDiagnosticScan({
      ...baseOptions,
      provider: providerWith([]),
      fetchImpl: makeFetch(),
    });
    expect(report.status).toBe('completed');
    expect(report.diagnostics).toEqual([]);
    expect(report.findings).toEqual([]);
    expect(report.error).toBeNull();
  });

  it('reports partial when a source file has a parse error', async () => {
    const report = await runDiagnosticScan({
      ...baseOptions,
      provider: providerWith([
        {
          path: 'broken.ts',
          content: "import flagsmith from '@flagsmith/flagsmith';\nflagsmith.hasFeature('broken\n",
        },
      ]),
      fetchImpl: makeFetch(),
    });
    expect(report.status).toBe('partial');
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ filePath: 'broken.ts', kind: 'parse_error' }),
    ]);
  });

  it('reports partial when a source file cannot be read', async () => {
    const report = await runDiagnosticScan({
      ...baseOptions,
      provider: providerWith([{ path: 'unreadable.ts', error: 'simulated read failure' }]),
      fetchImpl: makeFetch(),
    });
    expect(report.status).toBe('partial');
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ filePath: 'unreadable.ts', kind: 'read_error' }),
    ]);
    expect(report.findings).toEqual([]);
  });

  it('reports failed on snapshot errors without rule findings', async () => {
    const report = await runDiagnosticScan({
      ...baseOptions,
      provider: providerWith([]),
      fetchImpl: makeFetch(401),
    });
    expect(report.status).toBe('failed');
    expect(report.error).toMatchObject({ kind: 'authentication' });
    expect(report.findings).toEqual([]);
  });
});
