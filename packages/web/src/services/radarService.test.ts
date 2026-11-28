import { describe, expect, it } from 'vitest';
import type { ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from './scanService.js';
import { buildRadarGraph, filterGraph } from './radarService.js';

const report = (repository: string | null, ruleId: 'FD001' | 'FD006' = 'FD001'): ScanReport => ({
  schemaVersion: 1,
  status: 'completed',
  project: { id: 1, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-11-27T00:00:00.000Z',
  repository,
  commit: null,
  summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 1, skippedFiles: 0 },
  findings: [
    {
      id: 'fd-1',
      ruleId,
      severity: ruleId === 'FD001' ? 'error' : 'info',
      confidence: 'high',
      flagName: ruleId === 'FD001' ? 'missing_flag' : null,
      environment: 'production',
      repository,
      filePath: 'src/app.ts',
      line: 3,
      column: 12,
      message: 'Finding',
      suggestion: null,
      origin: 'ast',
    },
  ],
  diagnostics: [],
  error: null,
  dependencies: [],
});

const scan: StoredScan = {
  id: 'scan-1',
  importedAt: '2026-11-28T00:00:00.000Z',
  report: report('acme/web'),
};

describe('radarService', () => {
  it('builds repository → file → flag → environment edges from real findings', () => {
    const graph = buildRadarGraph([scan]);
    expect(graph.nodes.map((node) => node.type)).toEqual(
      expect.arrayContaining(['repository', 'file', 'flag', 'environment']),
    );
    expect(graph.edges).toHaveLength(3);
    expect(graph.edges[0]).toMatchObject({ state: 'missing', label: 'contains' });
  });

  it('marks dynamic references with cyan state and unresolved label', () => {
    const dynamic: StoredScan = { ...scan, report: report('acme/web', 'FD006'), id: 'scan-2' };
    const graph = buildRadarGraph([dynamic]);
    expect(graph.nodes.find((node) => node.type === 'flag')?.label).toBe('Unresolved reference');
    expect(graph.nodes.find((node) => node.type === 'flag')?.state).toBe('dynamic');
  });

  it('filters nodes and keeps only connecting edges', () => {
    const graph = buildRadarGraph([scan]);
    const filtered = filterGraph(graph, { query: 'app.ts' });
    expect(filtered.nodes.length).toBeLessThan(graph.nodes.length);
    expect(filtered.edges.length).toBeLessThan(graph.edges.length);
  });
});
