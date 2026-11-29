import { errorMessage, redact, type FetchLike, type ScanReport } from '@flagdoctor/core';
import { readCliCredential, type CliCredential } from './credentials.js';
import type { SyncState } from './ui/components.js';

export type SyncKind = 'scan' | 'graph' | 'analyze';

export interface ProjectConfig {
  readonly projectName: string | null;
  readonly flagsmith: { readonly baseUrl: string; readonly projectRef: string } | null;
  readonly environments: Record<string, string>;
}

interface SyncDeps {
  readonly env: NodeJS.ProcessEnv;
  readonly fetchImpl?: FetchLike;
}

async function authorizedFetch(
  credential: CliCredential,
  path: string,
  init: RequestInit,
  deps: SyncDeps,
): Promise<Response> {
  const fetchImpl: FetchLike = deps.fetchImpl ?? globalThis.fetch;
  return fetchImpl(`${credential.apiUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${credential.token}`,
    },
    signal: AbortSignal.timeout(15_000),
  });
}

async function failureReason(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (response.status === 401) return 'login expired — run `flagdoctor login`';
  return body?.error?.message ?? `HTTP ${response.status}`;
}

/**
 * Uploads a report to the FlagDoctor API so the dashboard and other teammates see it.
 * Sync never changes the command's outcome: any problem is reported, not thrown.
 */
export async function syncReport(
  kind: SyncKind,
  report: ScanReport,
  deps: SyncDeps & { readonly enabled?: boolean },
): Promise<SyncState> {
  if (deps.enabled === false) return { kind: 'skipped', reason: 'disabled with --no-sync' };
  const credential = await readCliCredential(deps.env);
  if (!credential)
    return { kind: 'skipped', reason: 'run `flagdoctor login` to sync reports to the dashboard' };
  try {
    const response = await authorizedFetch(
      credential,
      '/api/v1/cli/scans',
      { method: 'POST', body: JSON.stringify({ kind, report }) },
      deps,
    );
    if (!response.ok) return { kind: 'failed', reason: await failureReason(response) };
    const payload = (await response.json()) as { scan: { id: string } };
    const web = webBaseUrl(deps.env, credential.apiUrl);
    return { kind: 'synced', scanId: payload.scan.id, url: `${web}/scans/${payload.scan.id}` };
  } catch (error) {
    return {
      kind: 'failed',
      reason: redact(errorMessage(error), [credential.token]),
    };
  }
}

/** Project config saved by the web onboarding (Flagsmith project and environment aliases). */
export async function fetchProjectConfig(deps: SyncDeps): Promise<ProjectConfig | null> {
  const credential = await readCliCredential(deps.env);
  if (!credential) return null;
  try {
    const response = await authorizedFetch(
      credential,
      '/api/v1/cli/project-config',
      { method: 'GET' },
      deps,
    );
    return response.ok ? ((await response.json()) as ProjectConfig) : null;
  } catch {
    return null;
  }
}

/** Saves what `flagdoctor init` configured (environment aliases) back to the project. */
export async function pushProjectConfig(
  input: { readonly environments: Record<string, string> },
  deps: SyncDeps,
): Promise<SyncState> {
  const credential = await readCliCredential(deps.env);
  if (!credential)
    return { kind: 'skipped', reason: 'run `flagdoctor login` to save this setup to your project' };
  try {
    const response = await authorizedFetch(
      credential,
      '/api/v1/cli/project-config',
      { method: 'PUT', body: JSON.stringify({ environments: input.environments }) },
      deps,
    );
    if (!response.ok) return { kind: 'failed', reason: await failureReason(response) };
    return { kind: 'synced', scanId: 'config', url: '' };
  } catch (error) {
    return { kind: 'failed', reason: redact(errorMessage(error), [credential.token]) };
  }
}

/**
 * Where the dashboard lives. Hosted FlagDoctor serves web and API on one origin, so the API URL
 * is the web URL; only local development splits them across ports.
 */
export function webBaseUrl(env: NodeJS.ProcessEnv, apiUrl: string): string {
  const explicit = env.FLAGDOCTOR_WEB_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(apiUrl);
  return local ? 'http://localhost:5173' : apiUrl.replace(/\/+$/, '');
}
