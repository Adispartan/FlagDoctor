import { describe, expect, it } from 'vitest';
import type { FetchLike } from '@flagdoctor/core';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
import { hashPassword, hashToken, randomToken } from './crypto.js';
import { MemoryStore } from './memory-store.js';
import type { User } from './store-types.js';

function testConfig() {
  return parseApiConfig({
    SESSION_SECRET: 'test-session-secret-value',
    CREDENTIAL_ENCRYPTION_KEY: '11'.repeat(32),
    DATABASE_URL: 'postgres://unused',
    WEB_ORIGIN: 'http://localhost:5173',
    API_PUBLIC_URL: 'http://localhost:3001',
    GITHUB_CLIENT_ID: 'gh-client',
    GITHUB_CLIENT_SECRET: 'gh-secret',
    GITLAB_CLIENT_ID: 'gl-client',
    GITLAB_CLIENT_SECRET: 'gl-secret',
  });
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

async function invitedUser(store: MemoryStore): Promise<{ token: string; workspaceId: string }> {
  const user: User = {
    id: randomToken(16),
    email: 'owner@example.test',
    passwordHash: await hashPassword('password123'),
    displayName: 'Owner',
    createdAt: new Date().toISOString(),
    disabledAt: null,
  };
  await store.createUser(user);
  const workspaceId = randomToken(16);
  await store.createWorkspace(
    { id: workspaceId, name: 'Test workspace', createdAt: new Date().toISOString() },
    user.id,
  );
  const token = randomToken();
  await store.createInvitation({
    id: randomToken(16),
    workspaceId,
    email: 'new@example.test',
    role: 'owner',
    tokenHash: hashToken(token),
    invitedBy: user.id,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    acceptedAt: null,
  });
  return { token, workspaceId };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function oauthFetch(): FetchLike {
  return async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/login/oauth/access_token') {
      return json({ access_token: 'gh-token', token_type: 'bearer', scope: 'repo' });
    }
    if (url.pathname === '/user') {
      return json({ id: 123, login: 'octocat', name: 'The Octocat' });
    }
    if (url.pathname === '/user/repos') {
      return json([{ id: 456, full_name: 'octocat/hello-world' }]);
    }
    return json({ detail: 'not found' }, 404);
  };
}

function flagsmithFetch(): FetchLike {
  return async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/projects/') {
      return json([{ id: 56836, uuid: 'uuid-1', name: 'flagdoctor-test', organisation: 1 }]);
    }
    if (url.pathname === '/api/v1/environments/') {
      return json({
        count: 1,
        next: null,
        previous: null,
        results: [{ id: 10, name: 'Development', api_key: 'dev-key', project: 56836 }],
      });
    }
    return json({ detail: 'not found' }, 404);
  };
}

function combinedFetch(): FetchLike {
  const oauth = oauthFetch();
  const flagsmith = flagsmithFetch();
  return async (input, init) => {
    const url = new URL(String(input));
    return url.pathname.startsWith('/api/v1/') ? flagsmith(input, init) : oauth(input, init);
  };
}

describe('onboarding and integrations API', () => {
  it('accepts an invitation, enforces CSRF and creates a project', async () => {
    const store = new MemoryStore();
    const app = buildApp({ config: testConfig(), store });
    const invited = await invitedUser(store);

    const accepted = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/invitations/accept',
      payload: { token: invited.token, name: 'New Owner', password: 'password123' },
    });
    expect(accepted.statusCode).toBe(200);
    const cookies = cookieJar(accepted);
    expect(cookies.fd_session).toBeTruthy();
    expect(cookies.fd_csrf).toBeTruthy();

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().workspaces).toHaveLength(1);

    const denied = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects`,
      headers: { cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}` },
      payload: { name: 'No CSRF' },
    });
    expect(denied.statusCode).toBe(403);

    const created = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects`,
      headers: {
        cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}`,
        'x-csrf-token': cookies.fd_csrf,
      },
      payload: { name: 'Intquo' },
    });
    expect(created.statusCode).toBe(200);
    expect(created.json().name).toBe('Intquo');
  }, 20000);

  it('connects GitHub OAuth and Flagsmith, then lists repositories', async () => {
    const store = new MemoryStore();
    const app = buildApp({ config: testConfig(), store, fetchImpl: combinedFetch() });
    const invited = await invitedUser(store);
    const accepted = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/invitations/accept',
      payload: { token: invited.token, name: 'New Owner', password: 'password123' },
    });
    const cookies = cookieJar(accepted);
    const headers = {
      cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}`,
      'x-csrf-token': cookies.fd_csrf,
    };

    const project = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects`,
      headers,
      payload: { name: 'Intquo' },
    });
    const projectId = String(project.json().id);

    const start = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects/${projectId}/oauth/github/start`,
      headers,
      payload: {},
    });
    expect(start.statusCode).toBe(200);
    const state = new URL(String(start.json().authorizeUrl)).searchParams.get('state');
    expect(state).toBeTruthy();

    const callback = await app.inject({
      method: 'GET',
      url: `/api/v1/oauth/github/callback?code=abc&state=${encodeURIComponent(String(state))}`,
    });
    expect(callback.statusCode).toBe(302);

    const repos = await app.inject({
      method: 'GET',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects/${projectId}/repositories?provider=github`,
      headers: { cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}` },
    });
    expect(repos.statusCode).toBe(200);
    expect(repos.json().repositories).toEqual([{ id: '456', fullName: 'octocat/hello-world' }]);

    const discovered = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects/${projectId}/flagsmith/discover`,
      headers,
      payload: { baseUrl: 'https://api.flagsmith.com/api/v1', token: 'org-token' },
    });
    expect(discovered.statusCode).toBe(200);
    expect(discovered.json().projects[0].name).toBe('flagdoctor-test');

    const connected = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects/${projectId}/flagsmith`,
      headers,
      payload: {
        baseUrl: 'https://api.flagsmith.com/api/v1',
        token: 'org-token',
        projectRef: '56836',
        environments: [{ alias: 'development', environment: 'Development' }],
      },
    });
    expect(connected.statusCode).toBe(200);

    const summary = await app.inject({
      method: 'GET',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects/${projectId}/summary`,
      headers: { cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}` },
    });
    expect(summary.json().flagsmith.status).toBe('active');
    expect(summary.json().oauth[0].provider).toBe('github');
  }, 20000);

  it('authorizes a CLI device and issues a scoped credential', async () => {
    const store = new MemoryStore();
    const app = buildApp({ config: testConfig(), store });
    const invited = await invitedUser(store);
    const accepted = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/invitations/accept',
      payload: { token: invited.token, name: 'New Owner', password: 'password123' },
    });
    const cookies = cookieJar(accepted);
    const headers = {
      cookie: `fd_session=${cookies.fd_session}; fd_csrf=${cookies.fd_csrf}`,
      'x-csrf-token': cookies.fd_csrf,
    };
    const project = await app.inject({
      method: 'POST',
      url: `/api/v1/workspaces/${invited.workspaceId}/projects`,
      headers,
      payload: { name: 'Intquo' },
    });
    const projectId = String(project.json().id);

    const device = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/device/authorize',
      payload: {},
    });
    expect(device.statusCode).toBe(200);
    const code = String(device.json().code);

    const pending = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/device/token',
      payload: { code },
    });
    expect(pending.json().status).toBe('pending');

    const confirm = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/device/confirm',
      headers,
      payload: { code, workspaceId: invited.workspaceId, projectId },
    });
    expect(confirm.statusCode).toBe(200);

    const token = await app.inject({
      method: 'POST',
      url: '/api/v1/cli/device/token',
      payload: { code },
    });
    expect(token.json().status).toBe('complete');
    const cliToken = String(token.json().token);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/cli/me',
      headers: { authorization: `Bearer ${cliToken}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().projectId).toBe(projectId);
  }, 20000);
});
