import { renderToString } from 'ink';
import { describe, expect, it } from 'vitest';
import type { FlagDependency, ScanReport } from '@flagdoctor/core';
import { DependencyTreeView } from './DependencyTreeView.js';
import { ScanReportView } from './ScanReportView.js';
import { InitView, LoginView } from './screens.js';
import { SyncNote } from './components.js';

const strip = (text: string): string => text.replace(/\u001B\[[0-9;]*m/g, '');
const screen = (element: Parameters<typeof renderToString>[0]): string =>
  strip(renderToString(element, { columns: 100 }));

const report: ScanReport = {
  schemaVersion: 1,
  status: 'completed',
  project: { id: 42, name: 'demo' },
  environment: 'production',
  fetchedAt: '2026-11-28T00:00:00.000Z',
  repository: 'acme/shop',
  commit: null,
  summary: { errors: 1, warnings: 1, info: 0, total: 2, scannedFiles: 4, skippedFiles: 1 },
  findings: [
    {
      id: 'fd-aaa',
      ruleId: 'FD001',
      severity: 'error',
      confidence: 'high',
      flagName: 'new_checkout',
      environment: 'production',
      repository: 'acme/shop',
      filePath: 'src/checkout.ts',
      line: 3,
      column: 29,
      message: "Flag 'new_checkout' is not defined in Flagsmith.",
      suggestion: "Did you mean 'new_checkout_v2'?",
      origin: 'snapshot',
    },
    {
      id: 'fd-bbb',
      ruleId: 'FDLLM',
      severity: 'warning',
      confidence: 'low',
      flagName: 'legacy_banner',
      environment: 'production',
      repository: null,
      filePath: null,
      line: null,
      column: null,
      message: 'Looks wired into the wrong layer.',
      suggestion: null,
      origin: 'llm',
    },
  ],
  diagnostics: [],
  error: null,
  dependencies: [],
};

const dependency: FlagDependency = {
  flagKey: 'ai_answer_enabled',
  flagName: 'ai_answer_enabled',
  status: 'matched',
  sites: [
    {
      repository: null,
      filePath: 'src/flags/FeatureFlags.java',
      enclosingClass: 'FeatureFlags',
      enclosingFunction: 'isAiAnswerEnabled',
      line: 70,
      column: 9,
      sdk: 'flagsmith-java-client',
      method: 'isFeatureEnabled',
      expectedType: 'boolean',
      resolution: 'literal',
      callers: [
        { filePath: 'src/QuestionController.java', className: 'QuestionController', functionName: 'getAiAnswer', layer: 'controller', depth: 1 },
      ],
      flow: [
        { filePath: 'src/QuestionService.java', className: 'QuestionService', functionName: 'getAIAnswer', layer: 'service', depth: 1 },
      ],
      callees: [],
    },
  ],
  files: ['src/flags/FeatureFlags.java'],
  classes: ['FeatureFlags'],
  functions: ['isAiAnswerEnabled'],
  relatedCode: [
    { filePath: 'src/Question.java', className: 'Question', layer: 'model', matchedTerms: ['answer'], functions: ['getAi_answer'] },
  ],
};

describe('ScanReportView', () => {
  const text = screen(<ScanReportView report={report} aiSummary={{ model: 'llama-test', text: 'Two risks found.' }} />);

  it('shows status, counts and where findings are', () => {
    expect(text).toContain('COMPLETED');
    expect(text).toContain('demo (#42)');
    expect(text).toContain('src/checkout.ts');
    expect(text).toContain('FD001');
    expect(text).toContain('new_checkout');
    expect(text).toContain(":3:29");
  });

  it('shows the suggestion, the AI label and the AI summary', () => {
    expect(text).toContain("Did you mean 'new_checkout_v2'?");
    expect(text).toContain('AI-assisted');
    expect(text).toContain('AI review · llama-test');
    expect(text).toContain('Two risks found.');
  });

  it('groups findings without a source location', () => {
    expect(text).toContain('(no source location)');
  });

  it('says so when a completed scan has no findings', () => {
    const clean = screen(<ScanReportView report={{ ...report, findings: [], summary: { ...report.summary, errors: 0, warnings: 0, total: 0 } }} />);
    expect(clean).toContain('No findings');
  });

  it('warns about incomplete and failed scans', () => {
    const partial = screen(<ScanReportView report={{ ...report, status: 'partial', diagnostics: [{ filePath: 'a.ts', line: 1, column: 1, kind: 'parse_error', message: 'bad' }] }} />);
    expect(partial).toContain('Scan incomplete');
    const failed = screen(<ScanReportView report={{ ...report, status: 'failed', error: { kind: 'authentication', message: 'denied' } }} />);
    expect(failed).toContain('Scan failed (authentication)');
  });
});

describe('DependencyTreeView', () => {
  it('shows the flag, class, function, layer-tagged callers, flow and related code', () => {
    const text = screen(<DependencyTreeView dependencies={[dependency]} environment="development" />);
    expect(text).toContain('ai_answer_enabled');
    expect(text).toContain('class FeatureFlags');
    expect(text).toContain('isAiAnswerEnabled()');
    expect(text).toContain('controller QuestionController.getAiAnswer()');
    expect(text).toContain('service QuestionService.getAIAnswer()');
    expect(text).toContain('related code');
    expect(text).toContain('Question');
  });

  it('flags a check nothing calls', () => {
    const site = { ...dependency.sites[0]!, callers: [], flow: [] };
    const text = screen(<DependencyTreeView dependencies={[{ ...dependency, relatedCode: [], sites: [site] }]} />);
    expect(text).toContain('nothing in the scanned code calls isAiAnswerEnabled()');
  });

  it('handles an empty map', () => {
    expect(screen(<DependencyTreeView dependencies={[]} />)).toContain('No flag dependencies');
  });
});

describe('other screens', () => {
  it('shows the device code while waiting for login', () => {
    const text = screen(<LoginView phase={{ kind: 'waiting', code: 'ABC-123', url: 'http://localhost:5173/device' }} />);
    expect(text).toContain('ABC-123');
    expect(text).toContain('http://localhost:5173/device');
  });

  it('summarises init and the sync outcome', () => {
    const text = screen(
      <InitView configPath="flagdoctor.yaml" fromProject="Shop" environments={['production']} sync={{ kind: 'synced', scanId: 'config', url: '' }} />,
    );
    expect(text).toContain('flagdoctor.yaml');
    expect(text).toContain('Shop');
    expect(text).toContain('flagdoctor scan --env production');
  });

  it('explains each sync outcome', () => {
    expect(screen(<SyncNote state={{ kind: 'synced', scanId: 'abcdef123456', url: 'http://web/scans/1' }} />)).toContain('http://web/scans/1');
    expect(screen(<SyncNote state={{ kind: 'failed', reason: 'boom' }} />)).toContain('Not synced: boom');
    expect(screen(<SyncNote state={{ kind: 'skipped', reason: 'run login' }} />)).toContain('run login');
  });
});
