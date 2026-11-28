import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, MemoryStore, parseApiConfig } from '@flagdoctor/api';
import type { FetchLike } from '@flagdoctor/core';
import { runCli } from './index.js';

const fixtureRoot = fileURLToPath(new URL('../test/fixtures/e2e/', import.meta.url));
const API = 'http://api.test';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function flagsmith(): FetchLike {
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
  const routes: Record<string, unknown> = {
    '/api/v1/projects/': [{ id: 42, uuid: 'u', name: 'demo', organisation: 1 }],
    '/api/v1/environments/': page([{ id: 11, name: 'Production', api_key: 'env_key', project: 42 }]),
    '/api/v1/projects/42/features/': page([
      feature(1, 'present_flag'),
      feature(3, 'archived_flag', true),
      feature(4, 'font_size'),
    ]),
    '/api/v1/environments/env_key/featurestates/': page([state(1, true), state(4, true)]),
  };
  return async (input) => {
    const body = routes[new URL(String(input)).pathname];
    return body === undefined ? json({ detail: 'not found' }, 404) : json(body);
  };
}

function cookies(response: { headers: Record<string, unknown> }): Record<string, string> {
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

let configDir: string;
beforeEach(async () => {
  configDir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-e2e-'));
});
afterEach(async () => {
  await rm(configDir, { recursive: true, force: true });
});

describe('CLI -> API -> web, end to end', () => {
  it('stores what scan, graph and init send, and serves it to the web endpoints', async () => {
    const upstream = flagsmith();
    const store = new MemoryStore();
    const app = buildApp({
      config: parseApiConfig({
        SESSION_SECRET: 'test-session-secret-value',
        CREDENTIAL_ENCRYPTION_KEY: '22'.repeat(32),
        DATABASE_URL: 'postgres://unused',
      }),
      store,
      fetchImpl: upstream,
    });

    // A person signs up, creates a project and connects Flagsmith in the web app.
    const signup = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/signup',
      payload: { name: 'Dev', email: 'dev@example.test', password: 'password123' },
    });
    const jar = cookies(signup);
    const web = { cookie: `fd_session=${jar.fd_session}; fd_csrf=${jar.fd_csrf}`, 'x-csrf-token': jar.fd_csrf! };
    const workspaceId = String(signup.json().workspace.id);
    const projectId = String(
      (await app.inject({ method: 'POST', url: `/api/v1/workspaces/${workspaceId}/projects`, headers: web, payload: { name: 'Demo' } })).json().id,
    );
    const base = `/api/v1/workspaces/${workspaceId}/projects/${projectId}`;
    await app.inject({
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

    // The CLI authorises through the device flow and saves its credential.
    const device = await app.inject({ method: 'POST', url: '/api/v1/cli/device/authorize' });
    const code = String(device.json().code);
    await app.inject({ method: 'POST', url: '/api/v1/cli/device/confirm', headers: web, payload: { code, workspaceId, projectId } });
    const issued = await app.inject({ method: 'POST', url: '/api/v1/cli/device/token', payload: { code } });
    await writeFile(
      path.join(configDir, 'credentials.json'),
      JSON.stringify({ token: issued.json().token, apiUrl: API, workspaceId, projectId, obtainedAt: 'now' }),
    );

    // The CLI talks to the real API app; Flagsmith calls go to the fake upstream.
    const fetchImpl: FetchLike = async (input, init) => {
      const url = new URL(String(input));
      if (url.origin !== API) return upstream(input, init);
      const response = await app.inject({
        method: (init?.method ?? 'GET') as 'GET',
        url: `${url.pathname}${url.search}`,
        headers: init?.headers as Record<string, string>,
        payload: typeof init?.body === 'string' ? init.body : undefined,
      });
      return new Response(response.body, { status: response.statusCode, headers: { 'content-type': 'application/json' } });
    };
    const run = async (args: string[], cwd = fixtureRoot) => {
      const err: string[] = [];
      const code = await runCli(args, {
        stdout: () => undefined,
        stderr: (text) => err.push(text),
        cwd,
        env: { FLAGSMITH_TOKEN: 'flagsmith-secret', FLAGDOCTOR_CONFIG_DIR: configDir },
        fetchImpl,
        plain: true,
      });
      return { code, err: err.join('') };
    };

    const scan = await run(['scan', '--env', 'production', '--format', 'json']);
    expect(scan.code).toBe(1);
    expect(scan.err).toContain('Synced to FlagDoctor');
    const graph = await run(['graph', '--env', 'production']);
    expect(graph.code).toBe(0);
    expect(graph.err).toContain('Synced to FlagDoctor');

    const workDir = await mkdtemp(path.join(tmpdir(), 'flagdoctor-e2e-init-'));
    try {
      expect((await run(['init', '--ci'], workDir)).code).toBe(0);
      expect(await readFile(path.join(workDir, 'flagdoctor.yaml'), 'utf8')).toContain('production: Production');
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }

    // What the web pages read back.
    const list = await app.inject({ method: 'GET', url: `${base}/scans`, headers: web });
    const scans = list.json().scans as Array<{ id: string; kind: string; source: string; errors: number; flagCount: number }>;
    expect(scans.map((item) => item.kind).sort()).toEqual(['graph', 'scan']);
    expect(scans.every((item) => item.source === 'cli')).toBe(true);
    expect(scans.find((item) => item.kind === 'scan')?.errors).toBe(2);

    const detail = await app.inject({ method: 'GET', url: `${base}/scans/${scans[0]!.id}`, headers: web });
    const report = detail.json().report as { findings: unknown[]; dependencies: Array<{ flagName: string | null }> };
    expect(report.findings.length).toBeGreaterThan(0);
    expect(report.dependencies.map((item) => item.flagName)).toContain('present_flag');

    const deps = await app.inject({ method: 'GET', url: `${base}/dependencies`, headers: web });
    expect(deps.json().environments[0].environment).toBe('production');

    const audit = await app.inject({ method: 'GET', url: `${base}/audit`, headers: web });
    const events = (audit.json().events as Array<{ eventType: string }>).map((event) => event.eventType);
    expect(events).toEqual(expect.arrayContaining(['cli.scan', 'cli.graph', 'cli.init']));

    const everything = JSON.stringify(list.json()) + JSON.stringify(detail.json()) + audit.body;
    expect(everything).not.toContain('flagsmith-secret');
    expect(everything).not.toContain(String(issued.json().token));
  }, 60000);
});
