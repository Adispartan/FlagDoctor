import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanReportSchema, type FetchLike } from '@flagdoctor/core';
import { runCli } from './index.js';

const fixtureRoot = fileURLToPath(new URL('../test/fixtures/e2e/', import.meta.url));
const API = 'http://api.test';
const CLI_TOKEN = 'cli-secret-credential';

interface Call {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
  readonly authorization: string | null;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** A fake Flagsmith plus a fake FlagDoctor API that records every call made to it. */
function makeFetch(options: { apiStatus?: number; projectConfig?: unknown } = {}) {
  const calls: Call[] = [];
  const feature = (id: number, name: string, archived = false) => ({
    id,
    name,
    type: 'STANDARD',
    is_archived: archived,
    default_enabled: true,
    project: 42,
  });
  const state = (id: number, value: unknown) => ({
    id,
    feature: id,
    enabled: true,
    feature_state_value: value,
    environment: 11,
    identity: null,
    feature_segment: null,
  });
  const page = (results: unknown[]) => ({ count: results.length, next: null, previous: null, results });
  const flagsmith: Record<string, unknown> = {
    '/api/v1/projects/': [{ id: 42, uuid: 'u', name: 'demo', organisation: 1 }],
    '/api/v1/environments/': page([{ id: 11, name: 'Production', api_key: 'env_key_prod', project: 42 }]),
    '/api/v1/projects/42/features/': page([
      feature(1, 'present_flag'),
      feature(3, 'archived_flag', true),
      feature(4, 'font_size'),
    ]),
    '/api/v1/environments/env_key_prod/featurestates/': page([state(1, true), state(4, true)]),
  };

  const fetchImpl: FetchLike = async (input, init) => {
    const url = new URL(String(input));
    if (url.origin === API) {
      const headers = init?.headers as Record<string, string> | undefined;
      calls.push({
        method: init?.method ?? 'GET',
        path: url.pathname,
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : null,
        authorization: headers?.Authorization ?? null,
      });
      if (options.apiStatus !== undefined && options.apiStatus >= 400) {
        return jsonResponse({ error: { message: 'API unavailable' } }, options.apiStatus);
      }
      if (url.pathname === '/api/v1/cli/scans') return jsonResponse({ scan: { id: 'scan-123' } }, 201);
      if (url.pathname === '/api/v1/cli/project-config') {
        return jsonResponse(options.projectConfig ?? { ok: true });
      }
      return jsonResponse({ detail: 'not found' }, 404);
    }
    const body = flagsmith[url.pathname];
    return body === undefined ? jsonResponse({ detail: 'Not found' }, 404) : jsonResponse(body);
  };
  return { fetchImpl, calls };
}

let configDir: string;

beforeEach(async () => {
  configDir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-sync-'));
});
afterEach(async () => {
  await rm(configDir, { recursive: true, force: true });
});

async function login(): Promise<void> {
  await writeFile(
    path.join(configDir, 'credentials.json'),
    JSON.stringify({ token: CLI_TOKEN, apiUrl: API, workspaceId: 'w', projectId: 'p', obtainedAt: 'now' }),
  );
}

function run(args: string[], fetchImpl: FetchLike, cwd = fixtureRoot) {
  const out: string[] = [];
  const err: string[] = [];
  const code = runCli(args, {
    stdout: (text) => out.push(text),
    stderr: (text) => err.push(text),
    cwd,
    env: { FLAGSMITH_TOKEN: 'flagsmith-secret', FLAGDOCTOR_CONFIG_DIR: configDir },
    fetchImpl,
    plain: true,
  });
  return { code, out: () => out.join(''), err: () => err.join('') };
}

describe('report sync to the FlagDoctor API', () => {
  it('uploads the scan report with the CLI credential, without changing the output', async () => {
    await login();
    const { fetchImpl, calls } = makeFetch();
    const result = run(['scan', '--env', 'production', '--format', 'json'], fetchImpl);

    expect(await result.code).toBe(1);
    const upload = calls.find((call) => call.path === '/api/v1/cli/scans');
    expect(upload).toMatchObject({ method: 'POST', authorization: `Bearer ${CLI_TOKEN}` });
    expect((upload?.body as { kind: string }).kind).toBe('scan');
    const sent = scanReportSchema.parse((upload?.body as { report: unknown }).report);
    expect(sent.dependencies.length).toBeGreaterThan(0);
    // stdout stays pure JSON so pipes keep working; the note goes to stderr.
    expect(() => JSON.parse(result.out())).not.toThrow();
    expect(result.err()).toContain('Synced to FlagDoctor (scan-123)');
    expect(result.out() + result.err()).not.toContain(CLI_TOKEN);
    expect(result.out() + result.err()).not.toContain('flagsmith-secret');
  });

  it('syncs graph and analyze reports with their own kind', async () => {
    await login();
    const graph = makeFetch();
    await run(['graph', '--env', 'production'], graph.fetchImpl).code;
    expect((graph.calls.find((c) => c.path === '/api/v1/cli/scans')?.body as { kind: string }).kind).toBe('graph');

    const analyze = makeFetch();
    const withGroq: FetchLike = async (input, init) => {
      if (String(input).includes('api.groq.com')) {
        return jsonResponse({
          choices: [{ message: { content: JSON.stringify({ summary: 'ok', findings: [] }) } }],
        });
      }
      return analyze.fetchImpl(input, init);
    };
    const out: string[] = [];
    await runCli(['analyze', '--env', 'production', '--format', 'json'], {
      stdout: (text) => out.push(text),
      stderr: () => undefined,
      cwd: fixtureRoot,
      env: { FLAGSMITH_TOKEN: 't', GROQ_API_KEY: 'g', FLAGDOCTOR_CONFIG_DIR: configDir },
      fetchImpl: withGroq,
      plain: true,
    });
    expect((analyze.calls.find((c) => c.path === '/api/v1/cli/scans')?.body as { kind: string }).kind).toBe('analyze');
  });

  it('does not upload with --no-sync or when not logged in', async () => {
    await login();
    const disabled = makeFetch();
    await run(['scan', '--env', 'production', '--format', 'json', '--no-sync'], disabled.fetchImpl).code;
    expect(disabled.calls).toEqual([]);

    await rm(path.join(configDir, 'credentials.json'));
    const anonymous = makeFetch();
    const result = run(['scan', '--env', 'production', '--format', 'json'], anonymous.fetchImpl);
    await result.code;
    expect(anonymous.calls).toEqual([]);
    expect(result.err()).toBe('');
  });

  it('keeps the scan result when the API is down', async () => {
    await login();
    const { fetchImpl } = makeFetch({ apiStatus: 503 });
    const result = run(['scan', '--env', 'production', '--format', 'json'], fetchImpl);
    expect(await result.code).toBe(1);
    expect(JSON.parse(result.out()).status).toBe('completed');
    expect(result.err()).toContain('Not synced: API unavailable');
  });

  it('tells the user to log in again when the credential is rejected', async () => {
    await login();
    const { fetchImpl } = makeFetch({ apiStatus: 401 });
    const result = run(['scan', '--env', 'production', '--format', 'json'], fetchImpl);
    await result.code;
    expect(result.err()).toContain('flagdoctor login');
  });
});

describe('init sync', () => {
  it('prefills flagdoctor.yaml from the project and saves its environment aliases', async () => {
    await login();
    const workDir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-init-sync-'));
    try {
      const { fetchImpl, calls } = makeFetch({
        projectConfig: {
          projectName: 'Shop',
          flagsmith: { baseUrl: 'https://flagsmith.example/api/v1', projectRef: '42' },
          environments: { production: 'Production', qa: 'QA' },
        },
      });
      const result = run(['init', '--ci'], fetchImpl, workDir);
      expect(await result.code).toBe(0);

      const yaml = await readFile(path.join(workDir, 'flagdoctor.yaml'), 'utf8');
      expect(yaml).toContain('baseUrl: https://flagsmith.example/api/v1');
      expect(yaml).toContain('project: 42');
      expect(yaml).toContain('qa: QA');
      expect(yaml).not.toContain(CLI_TOKEN);

      const put = calls.find((call) => call.method === 'PUT');
      expect(put?.path).toBe('/api/v1/cli/project-config');
      expect(put?.body).toEqual({ environments: { production: 'Production', qa: 'QA' } });
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });

  it('writes the starter template and makes no API call when not logged in', async () => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-init-anon-'));
    try {
      const { fetchImpl, calls } = makeFetch();
      expect(await run(['init', '--ci'], fetchImpl, workDir).code).toBe(0);
      expect(await readFile(path.join(workDir, 'flagdoctor.yaml'), 'utf8')).toContain('your-project-id-or-name');
      expect(calls).toEqual([]);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });
});
