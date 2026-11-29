import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { errorMessage, redact } from '@flagdoctor/core';
import type { OAuthProvider } from './store-types.js';

const run = promisify(execFile);
const CLONE_TIMEOUT_MS = 120_000;

/** Prefix of every temporary clone directory; the storage cleanup only ever deletes these. */
export const CLONE_PREFIX = 'flagdoctor-scan-';

/** Directory that holds temporary clones (FLAGDOCTOR_CLONE_DIR, default: the OS temp dir). */
export function cloneBaseDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.FLAGDOCTOR_CLONE_DIR?.trim();
  return configured ? path.resolve(configured) : os.tmpdir();
}

export interface RemoteClone {
  /** Temporary working copy. The caller must call cleanup() when finished. */
  readonly root: string;
  /** Resolved commit, when git can report one. */
  readonly commit: string | null;
  cleanup(): Promise<void>;
}

export interface CloneOptions {
  readonly provider: OAuthProvider;
  /** Repository full name (owner/name, including GitLab subgroups). */
  readonly fullName: string;
  readonly token: string;
  /** Configured provider API URL, used to derive the git clone base URL. */
  readonly apiUrl: string;
}

export type CloneRepository = (options: CloneOptions) => Promise<RemoteClone>;

/** Accept owner/name and GitLab subgroups; reject traversal and shell metacharacters. */
export function validateFullName(fullName: string): void {
  const segments = fullName.split('/');
  if (
    segments.length < 2 ||
    segments.some(
      (segment) =>
        segment === '' || segment === '.' || segment === '..' || !/^[A-Za-z0-9_.-]+$/.test(segment),
    )
  ) {
    throw new Error('Repository name must be a provider path such as owner/name');
  }
}

/** Derive a git base URL from the configured REST API URL without hard-coding hosts. */
export function gitBaseUrl(provider: OAuthProvider, apiUrl: string): string {
  const url = new URL(apiUrl);
  let hostname = url.hostname;
  let pathname = url.pathname.replace(/\/+$/, '');
  if (provider === 'github') {
    if (hostname.startsWith('api.')) hostname = hostname.slice(4);
    pathname = pathname.replace(/\/api\/v3$/, '');
  } else {
    pathname = pathname.replace(/\/api\/v4$/, '');
  }
  const port = url.port === '' ? '' : `:${url.port}`;
  return `${url.protocol}//${hostname}${port}${pathname}`;
}

export function cloneUrlFor(provider: OAuthProvider, apiUrl: string, fullName: string): string {
  validateFullName(fullName);
  return `${gitBaseUrl(provider, apiUrl)}/${fullName}.git`;
}

/**
 * Clone a remote repository into an isolated temporary directory using the
 * server-side OAuth token. The token is passed through git's environment
 * configuration, never through the command line or the repository URL.
 */
export async function cloneRepository(options: CloneOptions): Promise<RemoteClone> {
  const url = cloneUrlFor(options.provider, options.apiUrl, options.fullName);
  const host = new URL(url).hostname;
  const base = cloneBaseDir();
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, CLONE_PREFIX));
  const cleanup = async (): Promise<void> => {
    await rm(root, { recursive: true, force: true });
  };
  const gitEnv = {
    ...process.env,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: `http.${host}.extraheader`,
    GIT_CONFIG_VALUE_0: `Authorization: Bearer ${options.token}`,
    GIT_TERMINAL_PROMPT: '0',
  };
  try {
    await run('git', ['clone', '--depth', '1', url, root], {
      env: gitEnv,
      timeout: CLONE_TIMEOUT_MS,
      maxBuffer: 2 * 1024 * 1024,
    });
    const head = await run('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      env: gitEnv,
      timeout: 10_000,
      maxBuffer: 64 * 1024,
    });
    return { root, commit: head.stdout.trim() || null, cleanup };
  } catch (error) {
    await cleanup();
    throw new Error(`Remote clone failed: ${redact(errorMessage(error), [options.token])}`);
  }
}
