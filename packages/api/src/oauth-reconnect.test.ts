import { describe, expect, it } from 'vitest';
import type { FetchLike } from '@flagdoctor/core';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
import { MemoryStore } from './memory-store.js';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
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

/** GitHub whose behaviour for the repository listing can be switched mid-test. */
function fakeGithub() {
  const state = { repos: 'ok' as 'ok' | 'revoked' | 'down', tokenCounter: 0 };
  const fetchImpl: FetchLike = async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/login/oauth/access_token') {
      state.tokenCounter += 1;
      return json({ access_token: `gh-token-${state.tokenCounter}`, token_type: 'bearer' });
    }
    if (url.pathname === '/user') return json({ id: 123, login: 'octocat' });
    if (url.pathname === '/user/repos') {
      if (state.repos === 'revoked') return json({ message: 'Bad credentials' }, 401);
      if (state.repos === 'down') return json({ message: 'boom' }, 503);
      return json([{ id: 456, full_name: 'octocat/hello-world' }]);
    }
    return json({ detail: 'not found' }, 404);
  };
  return { state, fetchImpl };
}

async function setup() {
  const github = fakeGithub();
  const store = new MemoryStore();
  const app = buildApp({
    config: parseApiConfig({
      SESSION_SECRET: 'test-session-secret-value',
      CREDENTIAL_ENCRYPTION_KEY: '33'.repeat(32),
      DATABASE_URL: 'postgres://unused',
      GITHUB_CLIENT_ID: 'id',
      GITHUB_CLIENT_SECRET: 'secret',
    }),
    store,
    fetchImpl: github.fetchImpl,
  });
  const signup = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/signup',
    payload: { name: 'Dev', email: 'dev@example.test', password: 'password123' },
  });
  const jar = cookies(signup);
  const web = {
    cookie: `fd_session=${jar.fd_session}; fd_csrf=${jar.fd_csrf}`,
    'x-csrf-token': jar.fd_csrf!,
  };
  const workspaceId = String(signup.json().workspace.id);
  const projectId = String(
    (
      await app.inject({
        method: 'POST',
        url: `/api/v1/workspaces/${workspaceId}/projects`,
        headers: web,
        payload: { name: 'P' },
      })
    ).json().id,
  );
  const base = `/api/v1/workspaces/${workspaceId}/projects/${projectId}`;

  const connect = async (): Promise<void> => {
    const start = await app.inject({
      method: 'POST',
      url: `${base}/oauth/github/start`,
      headers: web,
      payload: {},
    });
    const state = new URL(String(start.json().authorizeUrl)).searchParams.get('state')!;
    const callback = await app.inject({
      method: 'GET',
      url: `/api/v1/oauth/github/callback?code=abc&state=${encodeURIComponent(state)}`,
    });
    expect(callback.statusCode).toBe(302);
  };
  const connections = async () =>
    (await app.inject({ method: 'GET', url: `${base}/summary`, headers: web })).json()
      .oauth as Array<{
      provider: string;
      revoked: boolean;
    }>;
  const repos = () =>
    app.inject({ method: 'GET', url: `${base}/repositories?provider=github`, headers: web });

  return { app, store, github, web, base, connect, connections, repos };
}

describe('OAuth reconnect', () => {
  it('lists repositories while the saved token works', async () => {
    const ctx = await setup();
    await ctx.connect();
    const response = await ctx.repos();
    expect(response.statusCode).toBe(200);
    expect(response.json().repositories).toEqual([{ id: '456', fullName: 'octocat/hello-world' }]);
  }, 20000);

  it('tells the user to reconnect when the provider rejects the token, and retires it', async () => {
    const ctx = await setup();
    await ctx.connect();
    ctx.github.state.repos = 'revoked';

    const response = await ctx.repos();
    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatchObject({ code: 'oauth_reauth_required' });
    expect(response.json().error.message).toContain('Reconnect GitHub');
    expect(response.body).not.toContain('gh-token');

    // The dead connection is revoked, so the UI shows "Connect" instead of failing again.
    expect((await ctx.connections()).every((connection) => connection.revoked)).toBe(true);
    const next = await ctx.repos();
    expect(next.statusCode).toBe(409);
    expect(next.json().error.message).toContain('Connect the provider first');

    const audit = await ctx.app.inject({
      method: 'GET',
      url: `${ctx.base}/audit`,
      headers: ctx.web,
    });
    expect(audit.body).toContain('oauth.expired');
  }, 20000);

  it('works again after reconnecting', async () => {
    const ctx = await setup();
    await ctx.connect();
    ctx.github.state.repos = 'revoked';
    await ctx.repos();

    ctx.github.state.repos = 'ok';
    await ctx.connect();
    const response = await ctx.repos();
    expect(response.statusCode).toBe(200);
    expect((await ctx.connections()).some((connection) => !connection.revoked)).toBe(true);
  }, 20000);

  it('reports a provider outage as 502 without revoking the connection', async () => {
    const ctx = await setup();
    await ctx.connect();
    ctx.github.state.repos = 'down';

    const response = await ctx.repos();
    expect(response.statusCode).toBe(502);
    expect(response.json().error).toMatchObject({ code: 'provider_unavailable' });
    expect((await ctx.connections()).some((connection) => !connection.revoked)).toBe(true);
  }, 20000);

  it('asks to reconnect when the stored token can no longer be decrypted', async () => {
    const ctx = await setup();
    await ctx.connect();
    const connection = ctx.store.oauthConnections[0]!;
    ctx.store.oauthConnections[0] = { ...connection, encryptedToken: 'not-valid-ciphertext' };

    const response = await ctx.repos();
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe('oauth_reauth_required');
  }, 20000);
});
