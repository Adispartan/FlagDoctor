import { describe, expect, it } from 'vitest';
import type { ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from './scanService.js';
import { availableEnvironments, compareEnvironments } from './comparisonService.js';

function scan(
  environment: string,
  flagName: string,
  ruleId: 'FD001' | 'FD002' = 'FD001',
): StoredScan {
  const report: ScanReport = {
    schemaVersion: 1,
    status: 'completed',
    project: { id: 1, name: 'demo' },
    environment,
    fetchedAt: '2026-11-27T00:00:00.000Z',
    repository: 'acme/web',
    commit: null,
    summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 1, skippedFiles: 0 },
    findings: [
      {
        id: `${environment}-${flagName}`,
        ruleId,
        severity: 'error',
        confidence: 'high',
        flagName,
        environment,
        repository: 'acme/web',
        filePath: 'src/app.ts',
        line: 3,
        column: 12,
        message: 'Finding',
        suggestion: null,
        origin: 'snapshot',
      },
    ],
    diagnostics: [],
    error: null,
    dependencies: [],
  };
  return { id: `${environment}-${flagName}`, importedAt: '2026-11-28T00:00:00.000Z', report };
}

describe('comparisonService', () => {
  const scans = [
    scan('development', 'shared_flag'),
    scan('production', 'shared_flag'),
    scan('development', 'dev_only'),
    scan('production', 'archived_flag', 'FD002'),
  ];

  it('discovers environments from real imported reports', () => {
    expect(availableEnvironments(scans)).toEqual(['development', 'production']);
  });

  it('classifies added, missing, archived and unchanged flags', () => {
    const result = compareEnvironments(scans, 'development', 'production');
    expect(result.rows.find((row) => row.flagName === 'dev_only')?.state).toBe('missing');
    expect(result.rows.find((row) => row.flagName === 'archived_flag')?.state).toBe('added');
    expect(result.rows.find((row) => row.flagName === 'shared_flag')?.state).toBe('same');
    expect(result.summary.same).toBe(1);
    expect(result.note).toContain('do not include full Flagsmith feature snapshots');
  });

  it('reports empty comparison when environments are absent', () => {
    const result = compareEnvironments([], 'a', 'b');
    expect(result.rows).toEqual([]);
    expect(result.summary.unavailable).toBe(0);
  });
});
