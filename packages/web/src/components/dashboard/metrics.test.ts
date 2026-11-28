import { describe, expect, it } from 'vitest';
import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';
import {
  DASHBOARD_RULES,
  fileCounts,
  formatScanTime,
  ruleStats,
  severityCounts,
  share,
  statusCounts,
} from './metrics.js';

function finding(id: string, ruleId: Finding['ruleId']): Finding {
  return {
    id,
    ruleId,
    severity: 'error',
    confidence: 'high',
    flagName: 'sample_flag',
    environment: 'production',
    repository: null,
    filePath: 'src/app.ts',
    line: 3,
    column: 12,
    message: 'sample finding',
    suggestion: null,
    origin: 'snapshot',
  };
}

function scan(
  id: string,
  options: {
    status?: ScanReport['status'];
    findings?: Finding[];
    scannedFiles?: number;
    skippedFiles?: number;
  } = {},
): StoredScan {
  const report: ScanReport = {
    schemaVersion: 1,
    status: options.status ?? 'completed',
    project: { id: 42, name: 'demo' },
    environment: 'production',
    fetchedAt: '2026-11-28T00:00:00.000Z',
    repository: null,
    commit: null,
    summary: {
      errors: 1,
      warnings: 2,
      info: 0,
      total: 3,
      scannedFiles: options.scannedFiles ?? 8,
      skippedFiles: options.skippedFiles ?? 2,
    },
    findings: options.findings ?? [],
    diagnostics: [],
    error: null,
    dependencies: [],
  };
  return { id, importedAt: '2026-11-28T01:00:00.000Z', report };
}

describe('dashboard metrics', () => {
  it('counts rules from real reports and links to the newest scan containing each rule', () => {
    const scans = [
      scan('scan-2', { findings: [finding('a', 'FD001'), finding('b', 'FDLLM')] }),
      scan('scan-1', { findings: [finding('c', 'FD001'), finding('d', 'FD006')] }),
    ];
    const stats = ruleStats(scans);

    expect(stats.map((item) => item.id)).toEqual(DASHBOARD_RULES.map((rule) => rule.id));
    expect(stats.find((item) => item.id === 'FD001')).toMatchObject({ count: 2, scanId: 'scan-2' });
    expect(stats.find((item) => item.id === 'FD006')).toMatchObject({ count: 1, scanId: 'scan-1' });
    expect(stats.find((item) => item.id === 'FD002')).toMatchObject({ count: 0, scanId: null });
  });

  it('computes status, severity and file proportions from the report data', () => {
    const scans = [scan('a'), scan('b', { status: 'partial' }), scan('c', { status: 'failed' })];
    expect(statusCounts(scans)).toEqual({ completed: 1, partial: 1, failed: 1 });
    expect(severityCounts(scans[0]!.report)).toEqual({ error: 1, warning: 2, info: 0, total: 3 });
    expect(fileCounts(scans[0]!.report)).toEqual({
      scanned: 8,
      skipped: 2,
      total: 10,
      scannedPercent: 80,
    });
    expect(share(1, 3)).toBe(33);
    expect(share(0, 0)).toBe(0);
  });

  it('formats timestamps without throwing on invalid values', () => {
    expect(formatScanTime('2026-11-28T01:00:00.000Z').date).toContain('2026');
    expect(formatScanTime('not-a-date')).toEqual({ date: 'not-a-date', time: '' });
  });
});
