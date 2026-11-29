import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { FetchLike, ScanReport } from '@flagdoctor/core';
import { buildApp } from './app.js';
import { createServerScanRegistrar } from './server-scans.js';
import { parseApiConfig } from './config.js';
import { encryptSecret, randomToken } from './crypto.js';
import { MemoryStore } from './memory-store.js';
import type { CloneOptions } from './remote-source.js';

const fixtureRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../cli/test/fixtures',
);

const GROQ_KEY = 'gsk_test_secret_key';

function testConfig(extra: Record<string, string> = {}) {
  return parseApiConfig({
    SESSION_SECRET: 'test-session-secret-value',
    CREDENTIAL_ENCRYPTION_KEY: '11'.repeat(32),
    DATABASE_URL: 'postgres://unused',
    FLAGDOCTOR_SCAN_ROOT: fixtureRoot,
    ...extra,
  });
}

interface GroqCall {
  readonly authorization: string | null;
  readonly body: { model: string; messages: Array<{ role: string; content: string }> };
}

/** Fake Groq: records what it was sent and answers with the given behaviour. */
function groqFetch(
  upstream: FetchLike,
  behaviour: 'ok' | 'unauthorized' | 'rate_limited' = 'ok',
): { fetchImpl: FetchLike; calls: GroqCall[] } {
  const calls: GroqCall[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    if (!String(input).includes('api.groq.com')) return upstream(input, init);
    const headers = init?.headers as Record<string, string> | undefined;
    calls.push({
      authorization: headers?.Authorization ?? null,
      body: JSON.parse(String(init?.body)),
    });
    if (behaviour === 'unauthorized')
      return json({ error: { message: `bad key ${GROQ_KEY}` } }, 401);
    if (behaviour === 'rate_limited') return json({ error: { message: 'slow down' } }, 429);
    return json({
      choices: [
        {
          message: {
            content: `<think>reasoning</think>${JSON.stringify({
              summary: 'present_flag is checked at module scope with no callers.',
              findings: [
                {
                  flagName: 'present_flag',
                  filePath: 'src/app.ts',
                  severity: 'error',
                  message: 'present_flag looks defined but never wired into a request path.',
                  suggestion: 'Call the check from the controller that owns this feature.',
                },
              ],
            })}`,
          },
        },
      ],
    });
  };
  return { fetchImpl, calls };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Flagsmith with one environment and three features, one of which is archived. */
function flagsmithFetch(): FetchLike {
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
  const features = [
    feature(1, 'present_flag'),
    feature(3, 'archived_flag', true),
    feature(4, 'font_size'),
  ];
  const states = [state(1, true), state(4, '12')];
  const page = (results: unknown[]) => ({
    count: results.length,
    next: null,
    previous: null,
    results,
  });
  return async (input) => {
    const url = new URL(String(input));
    switch (url.pathname) {
      case '/api/v1/projects/':
        return json([{ id: 42, uuid: 'u', name: 'demo', organisation: 1 }]);
      case '/api/v1/environments/':
        return json(page([{ id: 11, name: 'Production', api_key: 'env_key', project: 42 }]));
      case '/api/v1/projects/42/features/':
        return json(page(features));
      case '/api/v1/environments/env_key/featurestates/':
        return json(page(states));
      default:
        return json({ detail: 'not found' }, 404);
    }
  };
}

function cookieJar(response: { headers: Record<string, unknown> }): Record<string, string> {
  const raw = response.headers['set-cookie'];
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const jar: Record<string, string> = {};
  for (const value of values) {
    const [pair] = String(value).split(';');
    const [name, ...rest] = (pair ?? '').split('=');
    if (name) jar[name] = decodeURIComponent(rest.join('='));
  }
  return jar;
}

async function setup(
  options: {
    groq?: 'ok' | 'unauthorized' | 'rate_limited' | 'none';
    cloneRepository?: (input: CloneOptions) => Promise<{
      root: string;
      commit: string | null;
      cleanup(): Promise<void>;
    }>;
  } = {},
) {
  const store = new MemoryStore();
  const upstream = flagsmithFetch();
  const groq = groqFetch(upstream, options.groq === 'none' ? 'ok' : (options.groq ?? 'ok'));
  const app = buildApp({
    config: testConfig(options.groq && options.groq !== 'none' ? { GROQ_API_KEY: GROQ_KEY } : {}),
    store,
    fetchImpl: groq.fetchImpl,
    registerServerScans: createServerScanRegistrar(options.cloneRepository),
  });

  const signup = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/signup',
    payload: { name: 'Owner', email: 'owner@example.test', password: 'password123' },
  });
  const cookies = cookieJar(signup);
  const web = {
    cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}`,
    'x-csrf-token': cookies.fd_csrf!,
  };
  const workspaceId = String(signup.json().workspace.id);

  const project = await app.inject({
    method: 'POST',
    url: `/api/v1/workspaces/${workspaceId}/projects`,
    headers: web,
    payload: { name: 'Demo' },
  });
  const projectId = String(project.json().id);
  const base = `/api/v1/workspaces/${workspaceId}/projects/${projectId}`;

  const connected = await app.inject({
    method: 'POST',
    url: `${base}/flagsmith`,
    headers: web,
    payload: {
      baseUrl: 'https://api.flagsmith.com/api/v1',
      token: 'org-token',
      projectRef: '42',
      environments: [{ alias: 'production', environment: 'Production' }],
    },
  });
  expect(connected.statusCode).toBe(200);

  // CLI device flow -> scoped bearer credential.
  const device = await app.inject({ method: 'POST', url: '/api/v1/cli/device/authorize' });
  const code = String(device.json().code);
  const confirmed = await app.inject({
    method: 'POST',
    url: '/api/v1/cli/device/confirm',
    headers: web,
    payload: { code, workspaceId, projectId },
  });
  expect(confirmed.statusCode).toBe(200);
  const token = await app.inject({
    method: 'POST',
    url: '/api/v1/cli/device/token',
    payload: { code },
  });
  const cli = { authorization: `Bearer ${String(token.json().token)}` };

  return { app, store, web, cli, base, workspaceId, projectId, groqCalls: groq.calls };
}

function report(overrides: Partial<ScanReport> = {}): ScanReport {
  return {
    schemaVersion: 1,
    status: 'completed',
    project: { id: 42, name: 'demo' },
    environment: 'production',
    fetchedAt: '2026-11-28T00:00:00.000Z',
    repository: 'acme/shop',
    commit: null,
    summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 3, skippedFiles: 0 },
    findings: [
      {
        id: 'fd-1',
        ruleId: 'FD001',
        severity: 'error',
        confidence: 'high',
        flagName: 'missing_flag',
        environment: 'production',
        repository: 'acme/shop',
        filePath: 'src/app.ts',
        line: 4,
        column: 3,
        message: 'missing',
        suggestion: null,
        origin: 'snapshot',
      },
    ],
    diagnostics: [],
    error: null,
    dependencies: [
      {
        flagKey: 'missing_flag',
        flagName: 'missing_flag',
        status: 'missing',
        sites: [],
        files: ['src/app.ts'],
        classes: [],
        functions: [],
        relatedCode: [],
      },
    ],
    ...overrides,
  };
}

describe('AI analysis', () => {
  async function stored(
    ctx: Awaited<ReturnType<typeof setup>>,
    overrides: Partial<ScanReport> = {},
  ) {
    const uploaded = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/cli/scans',
      headers: ctx.cli,
      payload: { kind: 'scan', report: report(overrides) },
    });
    return String(uploaded.json().scan.id);
  }

  it('reports whether AI is available without ever returning the key', async () => {
    const off = await setup();
    const offSummary = await off.app.inject({
      method: 'GET',
      url: `${off.base}/summary`,
      headers: off.web,
    });
    expect(offSummary.json().ai.configured).toBe(false);

    const on = await setup({ groq: 'ok' });
    const onSummary = await on.app.inject({
      method: 'GET',
      url: `${on.base}/summary`,
      headers: on.web,
    });
    expect(onSummary.json().ai).toMatchObject({
      configured: true,
      model: expect.stringMatching(/^qwen\//),
    });
    expect(onSummary.body).not.toContain(GROQ_KEY);
  }, 20000);

  it('is unavailable (503) until GROQ_API_KEY is set on the server', async () => {
    const ctx = await setup();
    const scanId = await stored(ctx);
    const response = await ctx.app.inject({
      method: 'POST',
      url: `${ctx.base}/scans/${scanId}/analyze`,
      headers: ctx.web,
    });
    expect(response.statusCode).toBe(503);
    expect(response.body).toContain('GROQ_API_KEY');
  }, 20000);

  it('analyzes a stored scan with Qwen, stores the result as a new scan and keeps the original', async () => {
    const ctx = await setup({ groq: 'ok' });
    const scanId = await stored(ctx);

    const response = await ctx.app.inject({
      method: 'POST',
      url: `${ctx.base}/scans/${scanId}/analyze`,
      headers: ctx.web,
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().scan).toMatchObject({ kind: 'analyze', source: 'web' });
    expect(response.json().analysis.findings).toBe(1);
    const analyzedId = String(response.json().scan.id);
    expect(analyzedId).not.toBe(scanId);

    // What was sent to the model: the server key, a Qwen model, and the scan + graph data.
    expect(ctx.groqCalls).toHaveLength(1);
    expect(ctx.groqCalls[0]!.authorization).toBe(`Bearer ${GROQ_KEY}`);
    expect(ctx.groqCalls[0]!.body.model).toMatch(/^qwen\//);
    const sent = ctx.groqCalls[0]!.body.messages.map((message) => message.content).join('\n');
    expect(sent).toContain('missing_flag');
    expect(sent).toContain('FD001');

    const analyzed = await ctx.app.inject({
      method: 'GET',
      url: `${ctx.base}/scans/${analyzedId}`,
      headers: ctx.web,
    });
    const body = analyzed.json().report as ScanReport;
    expect(body.analysis).toMatchObject({
      provider: 'groq',
      summary: expect.stringContaining('present_flag'),
    });
    const ai = body.findings.find((finding) => finding.origin === 'llm');
    expect(ai).toMatchObject({ ruleId: 'FDLLM', confidence: 'low', severity: 'warning' });
    expect(body.findings.some((finding) => finding.ruleId === 'FD001')).toBe(true);
    expect(body.summary.errors).toBe(1);

    const original = await ctx.app.inject({
      method: 'GET',
      url: `${ctx.base}/scans/${scanId}`,
      headers: ctx.web,
    });
    expect((original.json().report as ScanReport).analysis ?? null).toBeNull();
    expect(
      (original.json().report as ScanReport).findings.some((finding) => finding.origin === 'llm'),
    ).toBe(false);

    const audit = await ctx.app.inject({
      method: 'GET',
      url: `${ctx.base}/audit`,
      headers: ctx.web,
    });
    expect(audit.body).toContain('scan.analyzed');
    expect(audit.body + analyzed.body + response.body).not.toContain(GROQ_KEY);
  }, 20000);

  it('requires CSRF, an existing scan and a scan that produced data', async () => {
    const ctx = await setup({ groq: 'ok' });
    const scanId = await stored(ctx);
    const noCsrf = await ctx.app.inject({
      method: 'POST',
      url: `${ctx.base}/scans/${scanId}/analyze`,
      headers: { cookie: ctx.web.cookie },
    });
    expect(noCsrf.statusCode).toBe(403);
    const missing = await ctx.app.inject({
      method: 'POST',
      url: `${ctx.base}/scans/does-not-exist/analyze`,
      headers: ctx.web,
    });
    expect(missing.statusCode).toBe(404);

    const failedId = await stored(ctx, {
      status: 'failed',
      error: { kind: 'authentication', message: 'denied' },
      findings: [],
      dependencies: [],
    });
    const failed = await ctx.app.inject({
      method: 'POST',
      url: `${ctx.base}/scans/${failedId}/analyze`,
      headers: ctx.web,
    });
    expect(failed.statusCode).toBe(409);
    expect(ctx.groqCalls).toHaveLength(0);
  }, 20000);

  it('explains provider failures without leaking the key', async () => {
    const rejected = await setup({ groq: 'unauthorized' });
    const id = await stored(rejected);
    const auth = await rejected.app.inject({
      method: 'POST',
      url: `${rejected.base}/scans/${id}/analyze`,
      headers: rejected.web,
    });
    expect(auth.statusCode).toBe(502);
    expect(auth.body).toContain('GROQ_API_KEY');
    expect(auth.body).not.toContain(GROQ_KEY);

    const limited = await setup({ groq: 'rate_limited' });
    const limitedId = await stored(limited);
    const slow = await limited.app.inject({
      method: 'POST',
      url: `${limited.base}/scans/${limitedId}/analyze`,
      headers: limited.web,
    });
    expect(slow.statusCode).toBe(429);
  }, 20000);
});

describe('scan sync API', () => {
  it('hands the CLI an approval URL that already contains the device code', async () => {
    const { app } = await setup();
    const device = await app.inject({ method: 'POST', url: '/api/v1/cli/device/authorize' });
    const { code, verificationUri, verificationUriComplete } = device.json();
    expect(verificationUri).toMatch(/\/device$/);
    expect(new URL(verificationUriComplete).searchParams.get('code')).toBe(code);
    expect(new URL(verificationUriComplete).pathname).toBe('/device');
  }, 20000);

  it('rejects uploads without a valid CLI credential', async () => {
    const { app } = await setup();
    const none = await app.inject({ method: 'POST', url: '/api/v1/cli/scans', payload: {} });
    expect(none.statusCode).toBe(401);
    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/scans',
      headers: { authorization: `Bearer ${randomToken()}` },
      payload: { report: report() },
    });
    expect(bad.statusCode).toBe(401);
  }, 20000);

  it('stores a CLI report, then lists, reads and deletes it from the web side', async () => {
    const { app, cli, web, base } = await setup();

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/scans',
      headers: cli,
      payload: { kind: 'scan', report: { nope: true } },
    });
    expect(invalid.statusCode).toBe(400);

    const uploaded = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/scans',
      headers: cli,
      payload: { kind: 'graph', report: report() },
    });
    expect(uploaded.statusCode).toBe(201);
    const scanId = String(uploaded.json().scan.id);
    expect(uploaded.json().scan).toMatchObject({
      kind: 'graph',
      source: 'cli',
      flagCount: 1,
      errors: 1,
    });

    const list = await app.inject({ method: 'GET', url: `${base}/scans`, headers: web });
    expect(list.json().scans).toHaveLength(1);
    expect(list.json().scans[0]).not.toHaveProperty('report');

    const read = await app.inject({ method: 'GET', url: `${base}/scans/${scanId}`, headers: web });
    expect(read.statusCode).toBe(200);
    expect(read.json().report.findings[0].flagName).toBe('missing_flag');
    expect(read.json().report.dependencies).toHaveLength(1);

    const deps = await app.inject({ method: 'GET', url: `${base}/dependencies`, headers: web });
    expect(deps.json().environments).toEqual([
      expect.objectContaining({ environment: 'production', scanId }),
    ]);
    expect(deps.json().environments[0].dependencies[0].flagName).toBe('missing_flag');

    const noCsrf = await app.inject({
      method: 'DELETE',
      url: `${base}/scans/${scanId}`,
      headers: { cookie: web.cookie },
    });
    expect(noCsrf.statusCode).toBe(403);
    const deleted = await app.inject({
      method: 'DELETE',
      url: `${base}/scans/${scanId}`,
      headers: web,
    });
    expect(deleted.statusCode).toBe(200);
    const gone = await app.inject({ method: 'GET', url: `${base}/scans/${scanId}`, headers: web });
    expect(gone.statusCode).toBe(404);
  }, 20000);

  it('imports a report from the browser and removes a codebase', async () => {
    const { app, web, cli, base } = await setup();
    const imported = await app.inject({
      method: 'POST',
      url: `${base}/scans/import`,
      headers: web,
      payload: { report: report() },
    });
    expect(imported.statusCode).toBe(201);
    expect(imported.json().scan).toMatchObject({ source: 'web', kind: 'scan' });

    const noCsrf = await app.inject({
      method: 'POST',
      url: `${base}/scans/import`,
      headers: { cookie: web.cookie },
      payload: { report: report() },
    });
    expect(noCsrf.statusCode).toBe(403);
    const bad = await app.inject({
      method: 'POST',
      url: `${base}/scans/import`,
      headers: web,
      payload: { report: { nope: true } },
    });
    expect(bad.statusCode).toBe(400);

    await app.inject({
      method: 'PUT',
      url: '/api/v1/cli/project-config',
      headers: cli,
      payload: { repositoryRoot: 'e2e' },
    });
    const summary = await app.inject({ method: 'GET', url: `${base}/summary`, headers: web });
    const codebaseId = String(summary.json().codebases[0].id);
    const removed = await app.inject({
      method: 'DELETE',
      url: `${base}/codebases/${codebaseId}`,
      headers: web,
    });
    expect(removed.statusCode).toBe(200);
    const again = await app.inject({
      method: 'DELETE',
      url: `${base}/codebases/${codebaseId}`,
      headers: web,
    });
    expect(again.statusCode).toBe(404);
  }, 20000);

  it('keeps scans private to their project', async () => {
    const { app, store, cli } = await setup();
    await app.inject({
      method: 'POST',
      url: '/api/v1/cli/scans',
      headers: cli,
      payload: { report: report() },
    });

    const other = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: { name: 'Other', email: 'other@example.test', password: 'password123' },
    });
    const cookies = cookieJar(other);
    const headers = {
      cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}`,
      'x-csrf-token': cookies.fd_csrf!,
    };
    const stolen = store.scans[0]!;
    const response = await app.inject({
      method: 'GET',
      url: `/api/v1/workspaces/${String(other.json().workspace.id)}/projects/${stolen.projectId}/scans/${stolen.id}`,
      headers,
    });
    expect(response.statusCode).toBe(404);
  }, 20000);

  it('syncs init config: environment mappings and a local codebase', async () => {
    const { app, cli } = await setup();
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/v1/cli/project-config',
      headers: cli,
      payload: { environments: { staging: 'Staging' }, repositoryRoot: 'e2e' },
    });
    expect(saved.statusCode).toBe(200);

    const escaped = await app.inject({
      method: 'PUT',
      url: '/api/v1/cli/project-config',
      headers: cli,
      payload: { repositoryRoot: '../secrets' },
    });
    expect(escaped.statusCode).toBe(400);

    const config = await app.inject({
      method: 'GET',
      url: '/api/v1/cli/project-config',
      headers: cli,
    });
    expect(config.json().environments).toMatchObject({
      production: 'Production',
      staging: 'Staging',
    });
    expect(config.json().flagsmith).toMatchObject({ projectRef: '42' });
    expect(config.json().codebases).toEqual([
      expect.objectContaining({ displayName: 'e2e', provider: 'local' }),
    ]);
  }, 20000);

  it('runs a server-side scan of a local codebase and stores the result', async () => {
    const { app, cli, web, base } = await setup();
    await app.inject({
      method: 'PUT',
      url: '/api/v1/cli/project-config',
      headers: cli,
      payload: { repositoryRoot: 'e2e' },
    });

    const run = await app.inject({
      method: 'POST',
      url: `${base}/scans/run`,
      headers: web,
      payload: { environment: 'production' },
    });
    expect(run.statusCode).toBe(201);
    expect(run.json().scan).toMatchObject({
      source: 'web',
      environment: 'production',
      status: 'completed',
    });
    expect(run.json().scan.total).toBeGreaterThan(0);

    const read = await app.inject({
      method: 'GET',
      url: `${base}/scans/${String(run.json().scan.id)}`,
      headers: web,
    });
    const names = read
      .json()
      .report.dependencies.map((d: { flagName: string | null }) => d.flagName);
    expect(names).toContain('present_flag');
    expect(JSON.stringify(read.json())).not.toContain('org-token');

    const unmapped = await app.inject({
      method: 'POST',
      url: `${base}/scans/run`,
      headers: web,
      payload: { environment: 'nowhere' },
    });
    expect(unmapped.statusCode).toBe(400);
  }, 30000);

  it('clones a GitHub codebase and scans it with the stored OAuth token', async () => {
    const calls: CloneOptions[] = [];
    const { app, store, web, base, projectId, workspaceId } = await setup({
      cloneRepository: async (input) => {
        calls.push(input);
        const root = await mkdtemp(path.join(os.tmpdir(), 'flagdoctor-test-'));
        await mkdir(path.join(root, 'src'), { recursive: true });
        await copyFile(
          path.join(fixtureRoot, 'e2e', 'src', 'app.ts'),
          path.join(root, 'src', 'app.ts'),
        );
        return {
          root,
          commit: 'abc123',
          cleanup: async () => rm(root, { recursive: true, force: true }),
        };
      },
    });
    const codebaseId = randomToken(16);
    await store.createCodebase({
      id: codebaseId,
      projectId,
      provider: 'github',
      externalRepoId: '123',
      displayName: 'acme/shop',
      createdAt: new Date().toISOString(),
      createdBy: randomToken(16),
    });

    const missingConnection = await app.inject({
      method: 'POST',
      url: `${base}/scans/run`,
      headers: web,
      payload: { environment: 'production' },
    });
    expect(missingConnection.statusCode).toBe(409);

    await store.upsertOAuthConnection({
      id: randomToken(16),
      projectId,
      provider: 'github',
      providerAccountId: '1',
      encryptedToken: encryptSecret('oauth-token', '11'.repeat(32)),
      tokenFingerprint: randomToken(16),
      scopes: 'repo',
      createdAt: new Date().toISOString(),
      revokedAt: null,
    });
    const run = await app.inject({
      method: 'POST',
      url: `${base}/scans/run`,
      headers: web,
      payload: { environment: 'production', codebaseId },
    });
    expect(run.statusCode).toBe(201);
    expect(run.json().scan).toMatchObject({
      source: 'web',
      environment: 'production',
      repository: 'acme/shop',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      provider: 'github',
      fullName: 'acme/shop',
      token: 'oauth-token',
    });

    const read = await app.inject({
      method: 'GET',
      url: `${base}/scans/${String(run.json().scan.id)}`,
      headers: web,
    });
    expect(read.json().report.commit).toBe('abc123');
    expect(JSON.stringify(read.json())).not.toContain('oauth-token');
    expect(JSON.stringify(read.json())).not.toContain('org-token');

    const audit = await app.inject({
      method: 'GET',
      url: `/api/v1/workspaces/${workspaceId}/projects/${projectId}/audit`,
      headers: web,
    });
    const runEvent = audit
      .json()
      .events.find((event: { eventType: string }) => event.eventType === 'scan.run');
    expect(runEvent).toMatchObject({
      eventType: 'scan.run',
      metadata: { provider: 'github', repository: 'acme/shop' },
    });
  }, 30000);
});
