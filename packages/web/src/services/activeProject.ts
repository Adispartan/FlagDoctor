import { api, type ProjectDto, type WorkspaceDto } from './apiClient.js';

export interface ActiveProject {
  readonly workspaceId: string;
  readonly projectId: string;
  readonly projectName: string;
}

export const ACTIVE_PROJECT_KEY = 'flagdoctor-active-project';

export interface WorkspaceProjects {
  readonly workspace: WorkspaceDto;
  readonly projects: ProjectDto[];
}

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): KeyValueStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function readStored(store: KeyValueStorage | undefined): ActiveProject | null {
  try {
    const parsed = JSON.parse(
      store?.getItem(ACTIVE_PROJECT_KEY) ?? 'null',
    ) as Partial<ActiveProject> | null;
    if (parsed && typeof parsed.workspaceId === 'string' && typeof parsed.projectId === 'string') {
      return {
        workspaceId: parsed.workspaceId,
        projectId: parsed.projectId,
        projectName: parsed.projectName ?? '',
      };
    }
  } catch {
    // Fall through to discovery.
  }
  return null;
}

/** Remembers which project the dashboard shows. Only ids and a display name are stored. */
export function rememberActiveProject(
  project: ActiveProject,
  store: KeyValueStorage | undefined = browserStorage(),
): void {
  try {
    store?.setItem(ACTIVE_PROJECT_KEY, JSON.stringify(project));
  } catch {
    // Storage is a convenience only.
  }
}

/** Forgets the remembered project, so the next user of this browser never inherits it. */
export function forgetActiveProject(): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
  } catch {
    // Storage is a convenience only.
  }
}

/** All projects the signed-in user can choose from, grouped by workspace. */
export async function listWorkspaceProjects(): Promise<WorkspaceProjects[]> {
  const { workspaces } = await api.me();
  return Promise.all(
    workspaces.map(async (workspace) => ({
      workspace,
      projects: (await api.listProjects(workspace.id)).projects,
    })),
  );
}

/** Pure selection rule shared by the header switcher and dashboard pages. */
export function selectActiveProject(
  groups: readonly WorkspaceProjects[],
  store: KeyValueStorage | undefined = browserStorage(),
): ActiveProject | null {
  const stored = readStored(store);
  if (stored) {
    for (const group of groups) {
      if (group.workspace.id !== stored.workspaceId) continue;
      const match = group.projects.find((project) => project.id === stored.projectId);
      if (match) return { ...stored, projectName: match.name };
    }
  }

  for (const group of groups) {
    const first = group.projects[0];
    if (first) {
      const project = {
        workspaceId: group.workspace.id,
        projectId: first.id,
        projectName: first.name,
      };
      rememberActiveProject(project, store);
      return project;
    }
  }
  return null;
}

/**
 * The project every dashboard page reads from: the remembered one if it still exists,
 * otherwise the first project in the first workspace that has one. Null before onboarding.
 */
export async function resolveActiveProject(
  store: KeyValueStorage | undefined = browserStorage(),
): Promise<ActiveProject | null> {
  return selectActiveProject(await listWorkspaceProjects(), store);
}
