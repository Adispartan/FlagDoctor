import type { RepositoryView } from '../../services/repositoryService.js';
import type { OAuthProviderName } from '../../services/repositoryApi.js';

export type RepositoryProvider = OAuthProviderName | 'local' | 'scan';

export function share(value: number, total: number): number {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

export interface RepositoryMetrics {
  readonly total: number;
  readonly withActivity: number;
  readonly withFindings: number;
  readonly needsAttention: number;
}

/** Same definitions as the existing page: counts are derived only from real views. */
export function repositoryMetrics(repositories: readonly RepositoryView[]): RepositoryMetrics {
  return {
    total: repositories.length,
    withActivity: repositories.filter((repo) => repo.lastScanAt !== null).length,
    withFindings: repositories.filter((repo) => repo.findings > 0).length,
    needsAttention: repositories.filter(
      (repo) => repo.lastScanAt !== null && repo.latestStatus !== 'completed',
    ).length,
  };
}

function providerPrefix(provider: OAuthProviderName): string {
  return `${provider} · `;
}

/** Source identity is encoded in `path` by repositoryApi.sourceLabel(). */
export function providerOf(repository: RepositoryView): RepositoryProvider {
  if (repository.path.startsWith(providerPrefix('github'))) return 'github';
  if (repository.path.startsWith(providerPrefix('gitlab'))) return 'gitlab';
  if (repository.origin === 'registration') return 'local';
  return 'scan';
}

export function sourcePath(repository: RepositoryView): string {
  const prefix = providerPrefix('github');
  const gitlabPrefix = providerPrefix('gitlab');
  if (repository.path.startsWith(prefix)) return repository.path.slice(prefix.length);
  if (repository.path.startsWith(gitlabPrefix)) return repository.path.slice(gitlabPrefix.length);
  return repository.path;
}

/** Conservative duplicate check: never re-add a repository already on the project. */
export function isAlreadyAdded(
  repository: RepositoryView,
  provider: OAuthProviderName,
  fullName: string,
): boolean {
  if (repository.path === providerPrefix(provider) + fullName) return true;
  if (repository.origin === 'scan' && repository.path === fullName) return true;
  return false;
}

/** Splits "owner/name" or "group/subgroup/name" for compact provider rows. */
export function splitFullName(fullName: string): { owner: string; name: string } {
  const parts = fullName.split('/');
  if (parts.length < 2) return { owner: '', name: fullName };
  return { owner: parts.slice(0, -1).join('/'), name: parts[parts.length - 1] ?? fullName };
}

export function formatTime(iso: string | null): string {
  if (!iso) return 'Never scanned';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
