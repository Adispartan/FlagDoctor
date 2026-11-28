import { describe, expect, it } from 'vitest';
import {
  SCAN_STORAGE_KEY,
  deleteScan,
  getScan,
  importScanReport,
  listScans,
  type StoredScan,
} from './scanService.js';

/** Test-only report matching the real CLI JSON contract. Never shown as production data. */
const SAMPLE_REPORT = {
  schemaVersion: 1,
  status: 'completed',
  project: { id: 42, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-11-27T00:00:00.000Z',
  repository: null,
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
      repository: null,
      filePath: 'src/app.ts',
      line: 3,
      column: 12,
      message: 'Flag not found',
      suggestion: null,
      origin: 'snapshot',
    },
  ],
  diagnostics: [],
  error: null,
};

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

describe('scanService', () => {
  it('imports a valid CLI report and lists it as real imported data', () => {
    const storage = fakeStorage();
    const result = importScanReport(JSON.stringify(SAMPLE_REPORT), storage);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.scan.report.project?.name).toBe('demo');
    expect(listScans(storage)).toHaveLength(1);
    expect(getScan(result.scan.id, storage)?.report.environment).toBe('production');
    expect(storage.values.has(SCAN_STORAGE_KEY)).toBe(true);
  });

  it('rejects malformed JSON and schema-invalid reports without storing them', () => {
    const storage = fakeStorage();
    expect(importScanReport('{', storage).ok).toBe(false);
    expect(importScanReport('{"schemaVersion":9}', storage).ok).toBe(false);
    expect(listScans(storage)).toEqual([]);
  });

  it('deletes an imported scan and ignores corrupt storage entries', () => {
    const storage = fakeStorage();
    const imported = importScanReport(JSON.stringify(SAMPLE_REPORT), storage);
    if (!imported.ok) throw new Error('import failed');
    const corrupt: StoredScan[] = [{ id: 'bad', importedAt: 'x', report: {} as never }];
    storage.setItem(SCAN_STORAGE_KEY, JSON.stringify([...corrupt, imported.scan]));
    expect(listScans(storage)).toHaveLength(1);
    deleteScan(imported.scan.id, storage);
    expect(listScans(storage)).toEqual([]);
  });

  it('returns empty data when storage is unavailable', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(listScans(blocked)).toEqual([]);
    expect(importScanReport(JSON.stringify(SAMPLE_REPORT), blocked).ok).toBe(false);
  });
});
