import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '@flagdoctor/core';
import { createOAuthBridge } from './connect.js';
import { saveCliCredential } from './credentials.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function loggedInEnv(): Promise<NodeJS.ProcessEnv> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fd-connect-'));
  dirs.push(dir);
  const env: NodeJS.ProcessEnv = { FLAGDOCTOR_CONFIG_DIR: dir };
  await saveCliCredential(
    {
      token: 'cli-secret',
      apiUrl: 'https://fd.example',
      workspaceId: 'w',
      projectId: 'p',
      obtainedAt: '',
    },
    env,
  );
  return env;
}

const reply = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('createOAuthBridge', () => {
  it('opens the browser, waits for the connection, then lists repositories and gets the token', async () => {
    const env = await loggedInEnv();
    let meCalls = 0;
    const opened: string[] = [];
    const out: string[] = [];
    const fetchImpl: FetchLike = async (input, init) => {
      const url = String(input);
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer cli-secret');
      if (url.endsWith('/api/v1/cli/me')) {
        meCalls += 1;
        // Connected only on the third check, i.e. after the user approved in the browser.
        return reply({ oauth: meCalls >= 3 ? [{ provider: 'github', revoked: false }] : [] });
      }
      if (url.endsWith('/api/v1/cli/oauth/github/start')) {
        return reply({
          authorizeUrl: 'https://github.com/login/oauth/authorize?client_id=x&state=s',
        });
      }
      if (url.includes('/api/v1/cli/repositories?provider=github')) {
        return reply({ repositories: [{ id: '1', fullName: 'octo/app' }] });
      }
      if (url.endsWith('/api/v1/cli/oauth/github/token')) return reply({ token: 'gho_abc' });
      return reply({}, 404);
    };
    const bridge = createOAuthBridge({
      env,
      fetchImpl,
      stdout: (text) => out.push(text),
      openUrl: (url) => opened.push(url),
      wait: async () => undefined,
    });

    await bridge.ensureConnected('github');
    expect(opened).toEqual(['https://github.com/login/oauth/authorize?client_id=x&state=s']);
    expect(await bridge.listRepositories('github')).toEqual([{ id: '1', fullName: 'octo/app' }]);
    expect(await bridge.token('github')).toBe('gho_abc');
    // Neither the CLI credential nor the provider token is ever printed.
    expect(out.join('')).not.toContain('cli-secret');
    expect(out.join('')).not.toContain('gho_abc');
  });

  it('does not open the browser when the provider is already connected', async () => {
    const env = await loggedInEnv();
    const opened: string[] = [];
    const bridge = createOAuthBridge({
      env,
      fetchImpl: async () => reply({ oauth: [{ provider: 'gitlab', revoked: false }] }),
      openUrl: (url) => opened.push(url),
      stdout: () => undefined,
    });
    await bridge.ensureConnected('gitlab');
    expect(opened).toEqual([]);
  });

  it('times out when the browser approval never happens', async () => {
    const env = await loggedInEnv();
    const bridge = createOAuthBridge({
      env,
      fetchImpl: async (input) =>
        String(input).endsWith('/start')
          ? reply({ authorizeUrl: 'https://gitlab.com/oauth/authorize?state=s' })
          : reply({ oauth: [] }),
      openUrl: () => undefined,
      stdout: () => undefined,
      wait: async () => undefined,
      timeoutMs: 5,
    });
    await expect(bridge.ensureConnected('gitlab')).rejects.toThrow('Timed out');
  });

  it('reports a clear error when not logged in', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'fd-connect-'));
    dirs.push(dir);
    const bridge = createOAuthBridge({ env: { FLAGDOCTOR_CONFIG_DIR: dir } });
    await expect(bridge.ensureConnected('github')).rejects.toThrow('flagdoctor login');
  });
});
