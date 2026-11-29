import { describe, expect, it } from 'vitest';
import { buildScanCommand, formatBytes, MAX_IMPORT_BYTES, reportPreview } from './helpers.js';

const VALID_REPORT = {
  schemaVersion: 1,
  status: 'completed',
  project: { id: 42, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-11-28T00:00:00.000Z',
  repository: 'acme/shop',
  commit: null,
  summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 2, skippedFiles: 0 },
  findings: [],
  diagnostics: [],
  error: null,
};

describe('new scan helpers', () => {
  it('generates the same CLI command as before, with the production fallback', () => {
    expect(buildScanCommand('development')).toBe('flagdoctor scan --env development');
    expect(buildScanCommand('')).toBe('flagdoctor scan --env production');
  });

  it('formats file sizes and keeps the import limit at 25 MiB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(MAX_IMPORT_BYTES).toBe(25 * 1024 * 1024);
  });

  it('extracts report metadata only from schema-valid JSON', () => {
    expect(reportPreview(JSON.stringify(VALID_REPORT))).toEqual({
      project: 'demo',
      environment: 'production',
      status: 'completed',
      findings: 1,
    });
    expect(reportPreview('{bad json')).toBeNull();
    expect(reportPreview(JSON.stringify({ ...VALID_REPORT, schemaVersion: 99 }))).toBeNull();
  });
});
