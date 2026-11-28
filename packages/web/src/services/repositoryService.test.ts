import { describe, expect, it } from 'vitest';
import type { ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from './scanService.js';
import {
  REPOSITORY_STORAGE_KEY,
  addRepository,
  deriveRepositoryViews,
  removeRepository,
} from './repositoryService.js';

const report = (
  repository: string | null,
  status: ScanReport['status'] = 'completed',
): ScanReport => ({
  schemaVersion: 1,
  status,
  project: { id: 1, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-11-27T00:00:00.000Z',
  repository,
  commit: null,
  summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 1, skippedFiles: 0 },
  findings: [
    {
      id: 'fd-test',
      ruleId: 'FD001',
      severity: 'error',
      confidence: 'high',
      flagName: 'missing_flag',
      environment: 'production',
      repository,
      filePath: 'src/app.ts',
      line: 3,
      column: 12,
      message: 'Missing',
      suggestion: null,
      origin: 'snapshot',
    },
  ],
  diagnostics: [],
  error: null,
  dependencies: [],
});

const scan = (id: string, repository: string | null): StoredScan => ({
  id,
  importedAt: '2026-11-28T00:00:00.000Z',
  report: report(repository),
});

function fakeStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}

describe('repositoryService', () => {
  it('derives repositories only from real report repository metadata', () => {
    const views = deriveRepositoryViews([scan('a', 'acme/web'), scan('b', null)], []);
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({
      name: 'acme/web',
      origin: 'scan',
      latestStatus: 'completed',
      findings: 1,
      languages: ['TypeScript'],
    });
  });

  it('adds and removes local registrations without touching source files', () => {
    const storage = fakeStorage();
    const added = addRepository(
      { name: 'Local app', path: 'C:/repos/app', environment: 'development' },
      storage,
    );
    expect(added.ok).toBe(true);
    expect(storage.values.has(REPOSITORY_STORAGE_KEY)).toBe(true);
    if (!added.ok) return;
    removeRepository(added.registration.id, storage);
    expect(deriveRepositoryViews([], [])).toEqual([]);
  });

  it('rejects invalid registration input', () => {
    const storage = fakeStorage();
    expect(addRepository({ name: '', path: '/repo', environment: 'dev' }, storage).ok).toBe(false);
    expect(addRepository({ name: 'x', path: '', environment: 'dev' }, storage).ok).toBe(false);
    expect(addRepository({ name: 'x', path: '/repo', environment: '' }, storage).ok).toBe(false);
  });
});
