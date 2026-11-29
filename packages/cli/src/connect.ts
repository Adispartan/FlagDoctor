import { spawn } from 'node:child_process';
import { errorMessage, redact, type FetchLike } from '@flagdoctor/core';
import { readCliCredential, type CliCredential } from './credentials.js';

export type GitProvider = 'github' | 'gitlab';

export interface ProviderRepository {
  readonly id: string;
  readonly fullName: string;
}

/** What the setup wizard needs to use a GitHub/GitLab connection made in the browser. */
export interface OAuthBridge {
  /** True when connected already; otherwise opens the browser and waits for approval. */
  ensureConnected(provider: GitProvider): Promise<void>;
  listRepositories(provider: GitProvider): Promise<ProviderRepository[]>;
  /** Short-lived use only: pass it to git through the environment, never store or print it. */
  token(provider: GitProvider): Promise<string>;
}

export interface ConnectDeps {
  readonly env: NodeJS.ProcessEnv;
  readonly fetchImpl?: FetchLike;
  readonly stdout?: (text: string) => void;
  /** Overridable for tests; defaults to the OS default browser. */
  readonly openUrl?: (url: string) => void;
  readonly wait?: (milliseconds: number) => Promise<void>;
  readonly timeoutMs?: number;
}

/** Open a URL in the default browser. Never goes through a shell, so `&` in URLs is safe. */
export function openBrowser(url: string): void {
  const command =
    process.platform === 'win32'
      ? { file: 'rundll32', args: ['url.dll,FileProtocolHandler', url] }
      : process.platform === 'darwin'
        ? { file: 'open', args: [url] }
        : { file: 'xdg-open', args: [url] };
  try {
    const child = spawn(command.file, command.args, { detached: true, stdio: 'ignore' });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    // The URL is also printed, so the user can open it manually.
  }
}

interface MeResponse {
  readonly oauth?: readonly { provider: string; revoked: boolean }[];
}

export function createOAuthBridge(deps: ConnectDeps): OAuthBridge {
  const stdout = deps.stdout ?? ((text: string) => process.stdout.write(text));
  const fetchImpl: FetchLike = deps.fetchImpl ?? globalThis.fetch;
  const wait =
    deps.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const open = deps.openUrl ?? openBrowser;

  async function credential(): Promise<CliCredential> {
    const saved = await readCliCredential(deps.env);
    if (!saved) throw new Error("not logged in. Run 'flagdoctor login' first");
    return saved;
  }

  async function call(
    saved: CliCredential,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    return fetchImpl(`${saved.apiUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saved.token}` },
      signal: AbortSignal.timeout(20_000),
    });
  }

  async function failure(response: Response): Promise<Error> {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    if (response.status === 401) return new Error("login expired. Run 'flagdoctor login'");
    return new Error(body?.error?.message ?? `HTTP ${response.status}`);
  }

  async function isConnected(saved: CliCredential, provider: GitProvider): Promise<boolean> {
    const response = await call(saved, '/api/v1/cli/me');
    if (!response.ok) throw await failure(response);
    const me = (await response.json()) as MeResponse;
    return me.oauth?.some((item) => item.provider === provider && !item.revoked) === true;
  }

  return {
    async ensureConnected(provider) {
      const saved = await credential();
      if (await isConnected(saved, provider)) return;
      const start = await call(saved, `/api/v1/cli/oauth/${provider}/start`, { method: 'POST' });
      if (!start.ok) throw await failure(start);
      const { authorizeUrl } = (await start.json()) as { authorizeUrl: string };
      stdout(
        `Opening your browser to connect ${provider === 'github' ? 'GitHub' : 'GitLab'}.\n` +
          `If it does not open, visit:\n  ${authorizeUrl}\n`,
      );
      open(authorizeUrl);
      const deadline = Date.now() + (deps.timeoutMs ?? 5 * 60 * 1000);
      while (Date.now() < deadline) {
        await wait(2000);
        if (await isConnected(saved, provider)) {
          stdout(`${provider === 'github' ? 'GitHub' : 'GitLab'} connected.\n`);
          return;
        }
      }
      throw new Error('Timed out waiting for browser approval');
    },
    async listRepositories(provider) {
      const saved = await credential();
      const response = await call(saved, `/api/v1/cli/repositories?provider=${provider}`);
      if (!response.ok) throw await failure(response);
      return ((await response.json()) as { repositories: ProviderRepository[] }).repositories;
    },
    async token(provider) {
      const saved = await credential();
      const response = await call(saved, `/api/v1/cli/oauth/${provider}/token`);
      if (!response.ok) throw await failure(response);
      return ((await response.json()) as { token: string }).token;
    },
  };
}

/** Run a bridge step and turn failures into a message that never contains the CLI credential. */
export async function describeConnectError(
  error: unknown,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  const saved = await readCliCredential(env);
  return redact(errorMessage(error), saved ? [saved.token] : []);
}
