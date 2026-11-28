import { resolveActiveProject } from './activeProject.js';
import { api } from './apiClient.js';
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
