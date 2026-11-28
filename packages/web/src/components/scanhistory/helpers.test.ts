import { describe, expect, it } from 'vitest';
import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';
import {
  availableEnvironments,
  filterScans,
  formatExact,
  formatRelative,
  historyMetrics,
  sortScans,
} from './helpers.js';

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: 'fd-1',
    ruleId: 'FD001',
    severity: 'error',
    confidence: 'high',
    flagName: 'checkout_flag',
    environment: 'production',
    repository: 'acme/shop',
    filePath: 'src/checkout.ts',
    line: 3,
    column: 12,
    message: 'missing flag',
    suggestion: null,
    origin: 'snapshot',
    ...overrides,
  };
}

function scan(
  id: string,
  options: {
    status?: ScanReport['status'];
    environment?: string;
    project?: string;
    repository?: string | null;
    imports?: string;
    findings?: Finding[];
    total?: number;
  } = {},
): StoredScan {
  const report: ScanReport = {
    schemaVersion: 1,
    status: options.status ?? 'completed',
    project: { id: 42, name: options.project ?? 'demo' },
    environment: options.environment ?? 'production',
    fetchedAt: options.imports ?? '2026-11-28T00:00:00.000Z',
    repository: options.repository ?? 'acme/shop',
    commit: null,
    summary: {
      errors: options.total ?? 1,
      warnings: 0,
      info: 0,
      total: options.total ?? 1,
      scannedFiles: 4,
      skippedFiles: 0,
    },
    findings: options.findings ?? [finding()],
    diagnostics: [],
    error: null,
    dependencies: [],
  };
  return { id, importedAt: options.imports ?? '2026-11-28T00:00:00.000Z', report };
}

describe('scan history helpers', () => {
  it('derives non-overlapping status and finding metrics', () => {
    const scans = [
      scan('a'),
      scan('b', { status: 'partial', total: 0, findings: [] }),
      scan('c', { status: 'failed', total: 0, findings: [] }),
    ];
    expect(historyMetrics(scans)).toEqual({
      total: 3,
      completed: 1,
      withFindings: 1,
      needsReview: 2,
    });
  });

  it('preserves search across project, environment, repository, rule, flag and file', () => {
    const scans = [
      scan('match-project', { project: 'payments' }),
      scan('match-env', { environment: 'staging' }),
      scan('match-repo', { repository: 'team/api' }),
      scan('match-rule', { findings: [finding({ ruleId: 'FDLLM' })] }),
      scan('match-flag', { findings: [finding({ flagName: 'beta_checkout' })] }),
      scan('match-file', { findings: [finding({ filePath: 'src/runtime.ts' })] }),
    ];
    const expected: Record<string, string> = {
      payments: 'match-project',
      staging: 'match-env',
      'team/api': 'match-repo',
      FDLLM: 'match-rule',
      beta_checkout: 'match-flag',
      'runtime.ts': 'match-file',
    };
    for (const [needle, id] of Object.entries(expected)) {
      const matches = filterScans(scans, { query: needle, status: 'all', environment: 'all' });
      expect(matches.map((item) => item.id)).toContain(id);
    }
  });

  it('applies status and environment filters together', () => {
    const scans = [
      scan('a'),
      scan('b', { status: 'partial', environment: 'staging' }),
      scan('c', { status: 'partial', environment: 'production' }),
    ];
    expect(
      filterScans(scans, { query: '', status: 'partial', environment: 'production' }).map(
        (s) => s.id,
      ),
    ).toEqual(['c']);
  });

  it('sorts deterministically by newest, oldest, findings and status', () => {
    const scans = [
      scan('old', { imports: '2026-11-01T00:00:00.000Z', total: 5, status: 'completed' }),
      scan('new', { imports: '2026-11-28T00:00:00.000Z', total: 1, status: 'failed' }),
      scan('mid', { imports: '2026-11-14T00:00:00.000Z', total: 9, status: 'partial' }),
    ];
    expect(sortScans(scans, 'recent').map((s) => s.id)).toEqual(['new', 'mid', 'old']);
    expect(sortScans(scans, 'oldest').map((s) => s.id)).toEqual(['old', 'mid', 'new']);
    expect(sortScans(scans, 'findings').map((s) => s.id)).toEqual(['mid', 'old', 'new']);
    expect(sortScans(scans, 'status').map((s) => s.id)).toEqual(['old', 'mid', 'new']);
    expect(availableEnvironments(scans)).toEqual(['production']);
  });

  it('formats exact and relative timestamps without throwing on invalid values', () => {
    const now = new Date('2026-11-28T12:00:00.000Z');
    expect(formatRelative('2026-11-28T09:30:00.000Z', now)).toContain('Today');
    expect(formatRelative('2026-11-27T09:30:00.000Z', now)).toContain('Yesterday');
    expect(formatExact('not-a-date')).toBe('not-a-date');
  });
});
