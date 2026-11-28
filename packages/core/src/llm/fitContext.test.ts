import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTEXT_MAX_CHARS,
  fitAnalysisContext,
  type AnalysisContext,
  type AnalysisContextFlag,
} from './buildAnalysisContext.js';

const node = (n: number) => ({ className: `Class${n}`, functionName: `fn${n}`, layer: 'service' as const });

function flag(index: number, status: AnalysisContextFlag['status'] = 'matched'): AnalysisContextFlag {
  return {
    flagName: `feature_flag_number_${index}`,
    status,
    files: [`src/module${index}/File${index}.java`],
    classes: [`Class${index}`],
    functions: [`isEnabled${index}`],
    siteCount: 4,
    sites: Array.from({ length: 4 }, (_, i) => ({
      filePath: `src/module${index}/File${index}.java`,
      className: `Class${index}`,
      functionName: `isEnabled${index}`,
      line: 10 + i,
      method: 'isFeatureEnabled',
      expectedType: 'boolean',
      resolution: 'literal',
    })),
    exampleCallers: [node(1), node(2), node(3), node(4), node(5)],
    exampleCallees: [node(6), node(7)],
    exampleFlow: [node(8), node(9), node(10), node(11), node(12)],
    relatedByName: [{ className: `Related${index}`, layer: 'model', filePath: `src/Related${index}.java` }],
  };
}

function context(flags: AnalysisContextFlag[]): AnalysisContext {
  return {
    project: 'demo',
    environment: 'production',
    repository: null,
    scanStatus: 'completed',
    coverage: { scannedFiles: 10, skippedFiles: 0, diagnostics: 0 },
    flags,
    findings: [
      { ruleId: 'FD001', severity: 'error', flagName: 'feature_flag_number_0', filePath: 'a.java', line: 3, message: 'missing' },
    ],
  };
}

const length = (value: AnalysisContext): number => JSON.stringify(value).length;

describe('fitAnalysisContext', () => {
  it('leaves a small context untouched', () => {
    const small = context([flag(0), flag(1)]);
    expect(fitAnalysisContext(small)).toBe(small);
  });

  it('sheds detail before it sheds flags', () => {
    const base = context(Array.from({ length: 14 }, (_, index) => flag(index)));
    expect(length(base)).toBeGreaterThan(DEFAULT_CONTEXT_MAX_CHARS);

    const fitted = fitAnalysisContext(base);
    expect(length(fitted)).toBeLessThanOrEqual(DEFAULT_CONTEXT_MAX_CHARS);
    expect(fitted.omitted?.detail).toContain('related-by-name hints');
    expect(fitted.flags.every((item) => item.relatedByName.length === 0)).toBe(true);
    expect(fitted.flags.length).toBe(14);
  });

  it('keeps problem flags and all findings when whole flags must go', () => {
    const flags = Array.from({ length: 80 }, (_, index) => flag(index, index === 70 ? 'missing' : 'matched'));
    const fitted = fitAnalysisContext(context(flags));

    expect(length(fitted)).toBeLessThanOrEqual(DEFAULT_CONTEXT_MAX_CHARS);
    expect(fitted.flags.length).toBeLessThan(80);
    expect(fitted.omitted?.flags).toBe(80 - fitted.flags.length);
    expect(fitted.flags.some((item) => item.status === 'missing')).toBe(true);
    expect(fitted.findings).toHaveLength(1);
  });

  it('honours a custom budget', () => {
    const fitted = fitAnalysisContext(context([flag(0), flag(1), flag(2)]), 1500);
    expect(length(fitted)).toBeLessThanOrEqual(1500);
  });
});
