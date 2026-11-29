import { resolveActiveProject } from './activeProject.js';
import { api, ApiError } from './apiClient.js';
import {
  deriveRepositoryViews,
  type RepositoryRegistration,
  type RepositoryView,
} from './repositoryService.js';
import { loadScans } from './scanApi.js';

function sourceLabel(provider: string, displayName: string): string {
  return provider === 'local' ? displayName : `${provider} · ${displayName}`;
}

/** Codebases saved on the project (onboarding, CLI init or this page), merged with scan activity. */
export async function loadRepositoryViews(): Promise<RepositoryView[]> {
  const active = await resolveActiveProject();
  if (!active) return [];
  const [summary, scans] = await Promise.all([
    api.summary(active.workspaceId, active.projectId),
    loadScans(),
  ]);
  const environment = summary.flagsmith?.environments[0]?.alias ?? 'n/a';
  const registrations: RepositoryRegistration[] = summary.codebases.map((codebase) => ({
    id: codebase.id,
    name: codebase.displayName,
    path: sourceLabel(codebase.provider, codebase.displayName),
    environment,
    createdAt: codebase.createdAt ?? '',
  }));
  return deriveRepositoryViews(scans, registrations);
}

/** Saves a local codebase (a path relative to the API's scan root) on the active project. */
export async function addLocalCodebase(path: string): Promise<void> {
  const value = path.trim();
  if (!value) throw new Error('Source directory is required.');
  const active = await resolveActiveProject();
  if (!active) throw new Error('Create a project first.');
  await api.selectCodebases(active.workspaceId, active.projectId, [], [value]);
}

export async function removeCodebase(codebaseId: string): Promise<void> {
  const active = await resolveActiveProject();
  if (!active) return;
  await api.deleteCodebase(active.workspaceId, active.projectId, codebaseId);
}

export type OAuthProviderName = 'github' | 'gitlab';

export interface RemoteProviderRepositories {
  readonly provider: OAuthProviderName;
  readonly repositories: Array<{ id: string; fullName: string }>;
  readonly error: string | null;
  /** The provider rejected the saved token; the user must connect the account again. */
  readonly needsReconnect: boolean;
}

/** Repositories offered by every connected, non-revoked GitHub/GitLab account. */
export async function loadRemoteRepositories(): Promise<RemoteProviderRepositories[]> {
  const active = await resolveActiveProject();
  if (!active) return [];
  const summary = await api.summary(active.workspaceId, active.projectId);
  const connected = summary.oauth.filter(
    (
      connection,
    ): connection is { provider: OAuthProviderName; providerAccountId: string; revoked: boolean } =>
      !connection.revoked && (connection.provider === 'github' || connection.provider === 'gitlab'),
  );
  return Promise.all(
    connected.map(async ({ provider }) => {
      try {
        const result = await api.repositories(active.workspaceId, active.projectId, provider);
        return { provider, repositories: result.repositories, error: null, needsReconnect: false };
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) throw caught;
        return {
          provider,
          repositories: [],
          error:
            caught instanceof Error ? caught.message : `Could not list ${provider} repositories.`,
          needsReconnect: caught instanceof ApiError && caught.code === 'oauth_reauth_required',
        };
      }
    }),
  );
}

/** Adds selected provider repositories to the active project's codebases. */
export async function addRemoteCodebases(
  repositories: ReadonlyArray<{
    id: string;
    fullName: string;
    provider: OAuthProviderName;
  }>,
): Promise<void> {
  if (repositories.length === 0) return;
  const active = await resolveActiveProject();
  if (!active) throw new Error('Create a project first.');
  await api.selectCodebases(
    active.workspaceId,
    active.projectId,
    repositories.map((repository) => ({
      id: repository.id,
      fullName: repository.fullName,
      provider: repository.provider,
    })),
    [],
  );
}

export const OAUTH_RETURN_KEY = 'flagdoctor-oauth-return';

/**
 * Sends the user to GitHub/GitLab to (re)authorize, then back to `returnTo` once the API has
 * stored the new token. Used for first connection and to resync an expired one.
 */
export async function connectProvider(
  provider: OAuthProviderName,
  returnTo = '/repositories',
): Promise<void> {
  const active = await resolveActiveProject();
  if (!active) throw new Error('Create a project first.');
  const { authorizeUrl } = await api.oauthStart(active.workspaceId, active.projectId, provider);
  try {
    window.sessionStorage.setItem(OAUTH_RETURN_KEY, returnTo);
  } catch {
    // Without storage the API's default landing page is used.
  }
  window.location.assign(authorizeUrl);
}
