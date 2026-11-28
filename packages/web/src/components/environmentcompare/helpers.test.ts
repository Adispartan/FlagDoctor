import { describe, expect, it } from 'vitest';
import type { ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';
import type { ComparisonRow } from '../../services/comparisonService.js';
import {
  comparisonHealth,
  enrichRows,
  environmentInfo,
  filterRows,
  formatScanTime,
  STATE_EXPLANATION,
} from './helpers.js';

function scan(
  id: string,
  environment: string,
  flagName: string,
  options: {
    ruleId?: 'FD001' | 'FD002';
    severity?: 'error' | 'warning';
    status?: ScanReport['status'];
  } = {},
): StoredScan {
  const report: ScanReport = {
    schemaVersion: 1,
    status: options.status ?? 'completed',
    project: { id: 1, name: 'demo' },
    environment,
    fetchedAt: '2026-11-28T00:00:00.000Z',
    repository: 'acme/web',
    commit: null,
    summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 1, skippedFiles: 0 },
    findings: [
      {
        id: `${id}-finding`,
        ruleId: options.ruleId ?? 'FD001',
        severity: options.severity ?? 'error',
        confidence: 'high',
        flagName,
        environment,
        repository: 'acme/web',
        filePath: 'src/checkout.ts',
        line: 4,
        column: 9,
        message: 'Flag requires attention',
        suggestion: 'Check the environment',
        origin: 'snapshot',
      },
    ],
    diagnostics: [],
    error: null,
    dependencies: [],
  };
  return { id, importedAt: '2026-11-28T01:00:00.000Z', report };
}

const scans = [
  scan('a', 'development', 'shared_flag'),
  scan('b', 'production', 'shared_flag', { ruleId: 'FD002', severity: 'warning' }),
  scan('c', 'development', 'dev_only'),
  scan('d', 'production', 'broken', { status: 'partial' }),
];

const rows: ComparisonRow[] = [
  {
    flagName: 'shared_flag',
    first: 'present',
    second: 'present',
    firstRule: 'FD001',
    secondRule: 'FD002',
    firstSeverity: 'error',
    secondSeverity: 'warning',
    state: 'archived',
  },
  {
    flagName: 'dev_only',
    first: 'present',
    second: 'missing',
    firstRule: 'FD001',
    secondRule: null,
    firstSeverity: 'error',
    secondSeverity: null,
    state: 'missing',
  },
];

describe('environment comparison helpers', () => {
  it('enriches rows with the same evidence lookup used by comparison', () => {
    const enriched = enrichRows(rows, scans, 'development', 'production');
    expect(enriched[0]?.firstFinding?.filePath).toBe('src/checkout.ts');
    expect(enriched[0]?.secondFinding?.ruleId).toBe('FD002');
    expect(enriched[1]?.secondFinding).toBeNull();
    expect(enriched[1]?.messages).toContain('Flag requires attention');
  });

  it('filters by category, rule, severity, file path and text', () => {
    const enriched = enrichRows(rows, scans, 'development', 'production');
    const base = { query: '', state: 'all' as const, rule: 'all', severity: 'all', filePath: '' };
    expect(filterRows(enriched, { ...base, state: 'archived' })).toHaveLength(1);
    expect(filterRows(enriched, { ...base, rule: 'FD002' })).toHaveLength(1);
    expect(filterRows(enriched, { ...base, severity: 'warning' })).toHaveLength(1);
    expect(filterRows(enriched, { ...base, filePath: 'checkout.ts' })).toHaveLength(2);
    expect(filterRows(enriched, { ...base, query: 'dev_only' })).toHaveLength(1);
  });

  it('summarizes environment scan health and comparison attention areas', () => {
    const infos = [environmentInfo(scans, 'development'), environmentInfo(scans, 'production')];
    expect(infos[0]).toMatchObject({ total: 2, completed: 2, comparable: true });
    expect(infos[1]).toMatchObject({ total: 2, partial: 1, comparable: true });
    const health = comparisonHealth(enrichRows(rows, scans, 'development', 'production'), infos);
    expect(health.errorDifferences).toBe(2);
    expect(health.oneSided).toBe(1);
    expect(health.incompleteScans).toBe(1);
  });

  it('explains comparison states without claiming runtime truth', () => {
    expect(STATE_EXPLANATION.same).toContain('not proof');
    expect(formatScanTime('not-a-date')).toBe('not-a-date');
  });
});
