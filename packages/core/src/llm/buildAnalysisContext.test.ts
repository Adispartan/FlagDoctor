import type { ScanReport } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import { buildAnalysisContext } from './buildAnalysisContext.js';

const report: ScanReport = {
  schemaVersion: 1,
  status: 'completed',
  project: { id: 1, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-01-01T00:00:00.000Z',
  repository: null,
  commit: null,
  summary: { errors: 0, warnings: 0, info: 0, total: 0, scannedFiles: 1, skippedFiles: 0 },
  findings: [
    {
      id: 'fd-llm-1',
      ruleId: 'FDLLM',
      severity: 'warning',
      confidence: 'low',
      flagName: 'legacy_banner',
      environment: 'production',
      repository: null,
      filePath: null,
      line: null,
      column: null,
      message: 'from a previous AI pass',
      suggestion: null,
      origin: 'llm',
    },
  ],
  diagnostics: [],
  error: null,
  dependencies: [
    {
      flagKey: 'legacy_banner',
      flagName: 'legacy_banner',
      status: 'archived',
      files: ['src/ui.ts'],
      classes: ['Banner'],
      functions: ['renderBanner'],
      relatedCode: [],
      sites: [
        {
          repository: null,
          filePath: 'src/ui.ts',
          enclosingClass: 'Banner',
          enclosingFunction: 'renderBanner',
          line: 10,
          column: 4,
          sdk: 'flagsmith-js-client',
          method: 'hasFeature',
          expectedType: 'boolean',
          resolution: 'literal',
          callers: [
            { filePath: 'src/ui.controller.ts', className: null, functionName: 'handleRequest', layer: 'controller', depth: 1 },
          ],
          flow: [],
          callees: [
            { filePath: 'src/repo.ts', className: 'BannerRepository', functionName: 'save', layer: 'repository', depth: 1 },
          ],
        },
      ],
    },
  ],
};

describe('buildAnalysisContext', () => {
  it('samples the first site with impact data for exampleCallers/exampleCallees', () => {
    const context = buildAnalysisContext(report);
    expect(context.flags).toHaveLength(1);
    expect(context.flags[0]?.exampleCallers).toEqual([
      { className: null, functionName: 'handleRequest', layer: 'controller' },
    ]);
    expect(context.flags[0]?.exampleCallees).toEqual([
      { className: 'BannerRepository', functionName: 'save', layer: 'repository' },
    ]);
  });

  it('excludes prior FDLLM findings to avoid feeding the model its own output back', () => {
    const context = buildAnalysisContext(report);
    expect(context.findings).toEqual([]);
  });
});
