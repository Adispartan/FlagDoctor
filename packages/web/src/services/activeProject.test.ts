import { describe, expect, it } from 'vitest';
import {
  rememberActiveProject,
  selectActiveProject,
  type WorkspaceProjects,
} from './activeProject.js';

const groups: WorkspaceProjects[] = [
  {
    workspace: { id: 'ws1', name: 'Alpha', createdAt: '' },
    projects: [
      { id: 'p1', workspaceId: 'ws1', name: 'First', createdAt: '' },
      { id: 'p2', workspaceId: 'ws1', name: 'Second', createdAt: '' },
    ],
  },
  {
    workspace: { id: 'ws2', name: 'Beta', createdAt: '' },
    projects: [{ id: 'p3', workspaceId: 'ws2', name: 'Other', createdAt: '' }],
  },
];

function storage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: (): string | null => value,
    setItem: (_key: string, next: string): void => {
      value = next;
    },
  };
}

describe('active project selection', () => {
  it('keeps the remembered project when it still exists', () => {
    const store = storage();
    rememberActiveProject({ workspaceId: 'ws2', projectId: 'p3', projectName: 'Other' }, store);
    expect(selectActiveProject(groups, store)).toEqual({
      workspaceId: 'ws2',
      projectId: 'p3',
      projectName: 'Other',
    });
  });

  it('falls back to the first project and remembers it', () => {
    const store = storage(
      JSON.stringify({ workspaceId: 'ws1', projectId: 'deleted', projectName: 'Stale' }),
    );
    expect(selectActiveProject(groups, store)).toEqual({
      workspaceId: 'ws1',
      projectId: 'p1',
      projectName: 'First',
    });
    expect(JSON.parse(store.getItem() ?? 'null')).toMatchObject({
      projectId: 'p1',
    });
  });

  it('has no active project before onboarding', () => {
    expect(selectActiveProject([], storage())).toBeNull();
  });
});
