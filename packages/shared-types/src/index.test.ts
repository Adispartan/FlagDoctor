import { describe, expect, it } from 'vitest';
import {
  confidenceSchema,
  expectedTypeSchema,
  dependencySiteSchema,
  findingOriginSchema,
  findingSchema,
  flagDependencySchema,
  flagReferenceSchema,
  impactNodeSchema,
  flagSnapshotSchema,
  scanReportSchema,
  flagdoctorConfigSchema,
  referenceResolutionSchema,
  severitySchema,
  sourceProviderOptionsSchema,
  wrapperDefinitionSchema,
} from '@flagdoctor/shared-types';

describe('foundational shared contracts', () => {
  it('accepts each documented severity and rejects unknown values', () => {
    expect(severitySchema.parse('error')).toBe('error');
    expect(severitySchema.parse('warning')).toBe('warning');
    expect(severitySchema.parse('info')).toBe('info');
    expect(severitySchema.safeParse('critical').success).toBe(false);
  });

  it('accepts each documented confidence level', () => {
    expect(confidenceSchema.options).toEqual(['high', 'medium', 'low']);
    expect(confidenceSchema.safeParse('certain').success).toBe(false);
  });

  it('accepts each documented expected type', () => {
    expect(expectedTypeSchema.options).toEqual(['boolean', 'number', 'string', 'json', 'unknown']);
    expect(expectedTypeSchema.safeParse('object').success).toBe(false);
  });

  it('accepts each documented reference resolution', () => {
    expect(referenceResolutionSchema.options).toEqual(['literal', 'constant', 'dynamic', 'llm']);
    expect(referenceResolutionSchema.safeParse('guessed').success).toBe(false);
  });

  it('accepts each documented finding origin', () => {
    expect(findingOriginSchema.options).toEqual(['ast', 'llm', 'snapshot']);
    expect(findingOriginSchema.safeParse('runtime').success).toBe(false);
  });
});

describe('Phase 1C reporting contracts', () => {
  const finding = {
    id: 'fd-abcdef123456',
    ruleId: 'FD001',
    severity: 'error',
    confidence: 'high',
    flagName: 'missing_flag',
    environment: 'Production',
    repository: null,
    filePath: 'src/app.ts',
    line: 3,
    column: 12,
    message: 'Flag not found in snapshot',
    suggestion: 'Check spelling',
    origin: 'snapshot',
  };

  it('validates a finding and rejects unknown rule ids', () => {
    expect(findingSchema.safeParse(finding).success).toBe(true);
    expect(findingSchema.safeParse({ ...finding, ruleId: 'FD003' }).success).toBe(false);
  });

  it('accepts an FDLLM finding for AI-assisted analysis', () => {
    expect(findingSchema.safeParse({ ...finding, ruleId: 'FDLLM', origin: 'llm' }).success).toBe(
      true,
    );
  });

  it('accepts complete, partial and failed scan statuses', () => {
    for (const status of ['completed', 'partial', 'failed']) {
      expect(
        scanReportSchema.safeParse({
          schemaVersion: 1,
          status,
          project: null,
          environment: 'production',
          fetchedAt: null,
          repository: null,
          commit: null,
          summary: { errors: 0, warnings: 0, info: 0, total: 0, scannedFiles: 0, skippedFiles: 0 },
          findings: [],
          diagnostics: [],
          error: null,
        }).success,
      ).toBe(true);
    }
    expect(
      scanReportSchema.safeParse({
        schemaVersion: 1,
        status: 'unknown',
        project: null,
        environment: 'production',
        fetchedAt: null,
        repository: null,
        commit: null,
        summary: { errors: 0, warnings: 0, info: 0, total: 0, scannedFiles: 0, skippedFiles: 0 },
        findings: [],
        diagnostics: [],
        error: null,
      }).success,
    ).toBe(false);
  });

  it('validates a complete scan report', () => {
    expect(
      scanReportSchema.safeParse({
        schemaVersion: 1,
        status: 'completed',
        project: { id: 1, name: 'demo' },
        environment: 'Production',
        fetchedAt: '2026-11-27T00:00:00.000Z',
        repository: null,
        commit: null,
        summary: { errors: 1, warnings: 0, info: 0, total: 1, scannedFiles: 2, skippedFiles: 0 },
        findings: [finding],
        diagnostics: [],
        error: null,
      }).success,
    ).toBe(true);
  });

  it('accepts explicit environment mappings in config', () => {
    expect(
      flagdoctorConfigSchema.safeParse({
        flagsmith: {
          project: 'demo',
          environments: { development: 'Dev', production: 'Production' },
        },
      }).success,
    ).toBe(true);
    expect(flagdoctorConfigSchema.safeParse({ flagsmith: { project: 'demo' } }).success).toBe(
      false,
    );
  });
});

describe('canonical scanner contracts', () => {
  const reference = {
    flagName: 'new_checkout',
    resolution: 'literal',
    expectedType: 'boolean',
    repository: null,
    filePath: 'src/app.ts',
    line: 4,
    column: 24,
    sdk: 'flagsmith-js-client',
    method: 'hasFeature',
    snippet: 'flagsmith.hasFeature("new_checkout")',
    commit: null,
  };

  it('accepts a resolved reference and a dynamic reference', () => {
    expect(flagReferenceSchema.safeParse(reference).success).toBe(true);
    expect(
      flagReferenceSchema.safeParse({ ...reference, flagName: null, resolution: 'dynamic' })
        .success,
    ).toBe(true);
  });

  it('rejects a reference with an invalid resolution or non-positive line', () => {
    expect(flagReferenceSchema.safeParse({ ...reference, resolution: 'guessed' }).success).toBe(
      false,
    );
    expect(flagReferenceSchema.safeParse({ ...reference, line: 0 }).success).toBe(false);
  });

  it('defaults enclosingClass/enclosingFunction to null for older references', () => {
    const parsed = flagReferenceSchema.parse(reference);
    expect(parsed.enclosingClass).toBeNull();
    expect(parsed.enclosingFunction).toBeNull();
    expect(
      flagReferenceSchema.parse({
        ...reference,
        enclosingClass: 'CheckoutController',
        enclosingFunction: 'renderSummary',
      }),
    ).toMatchObject({ enclosingClass: 'CheckoutController', enclosingFunction: 'renderSummary' });
  });

  it('validates a flag dependency with its sites', () => {
    const dependency = {
      flagKey: 'new_checkout',
      flagName: 'new_checkout',
      status: 'matched',
      sites: [
        {
          repository: null,
          filePath: 'src/app.ts',
          enclosingClass: null,
          enclosingFunction: 'renderCheckout',
          line: 4,
          column: 24,
          sdk: 'flagsmith-js-client',
          method: 'hasFeature',
          expectedType: 'boolean',
          resolution: 'literal',
        },
      ],
      files: ['src/app.ts'],
      classes: [],
      functions: ['renderCheckout'],
    };
    expect(flagDependencySchema.safeParse(dependency).success).toBe(true);
    expect(flagDependencySchema.safeParse({ ...dependency, status: 'retired' }).success).toBe(
      false,
    );
  });

  it('defaults a dependency site to empty caller/callee impact chains', () => {
    const site = dependencySiteSchema.parse({
      repository: null,
      filePath: 'src/app.ts',
      enclosingClass: null,
      enclosingFunction: 'renderCheckout',
      line: 4,
      column: 24,
      sdk: 'flagsmith-js-client',
      method: 'hasFeature',
      expectedType: 'boolean',
      resolution: 'literal',
    });
    expect(site.callers).toEqual([]);
    expect(site.callees).toEqual([]);

    expect(
      impactNodeSchema.safeParse({
        filePath: 'src/controller.ts',
        className: 'CheckoutController',
        functionName: 'handle',
        layer: 'controller',
        depth: 1,
      }).success,
    ).toBe(true);
  });

  it('defaults scan report dependencies to an empty array for older reports', () => {
    const parsed = scanReportSchema.parse({
      schemaVersion: 1,
      status: 'completed',
      project: null,
      environment: 'production',
      fetchedAt: null,
      repository: null,
      commit: null,
      summary: { errors: 0, warnings: 0, info: 0, total: 0, scannedFiles: 0, skippedFiles: 0 },
      findings: [],
      diagnostics: [],
      error: null,
    });
    expect(parsed.dependencies).toEqual([]);
  });

  it('validates wrapper definitions without accepting secrets', () => {
    expect(
      wrapperDefinitionSchema.parse({
        name: 'isEnabled',
        argumentIndex: 0,
        expectedType: 'boolean',
      }),
    ).toMatchObject({ sdk: 'registered-wrapper' });
    expect(
      wrapperDefinitionSchema.safeParse({
        name: 'x',
        argumentIndex: 0,
        expectedType: 'boolean',
        token: 'secret',
      }).success,
    ).toBe(false);
  });

  it('rejects wrappers that impersonate reserved built-in SDK identities', () => {
    for (const sdk of ['flagsmith-js-client', 'flagsmith-java-client']) {
      expect(
        wrapperDefinitionSchema.safeParse({
          name: 'getValue',
          argumentIndex: 0,
          expectedType: 'number',
          sdk,
        }).success,
      ).toBe(false);
    }
  });
});

describe('Phase 1A shared contracts', () => {
  it('applies source provider defaults', () => {
    expect(sourceProviderOptionsSchema.parse({})).toEqual({
      include: [],
      exclude: [],
      maxFiles: 2000,
      maxFileBytes: 2_000_000,
      respectGitignore: true,
    });
  });

  it('validates a normalized snapshot', () => {
    const result = flagSnapshotSchema.safeParse({
      project: { id: 1, name: 'payments', uuid: null },
      environment: { id: 2, key: 'env_key', name: 'production' },
      fetchedAt: '2026-11-27T00:00:00.000Z',
      features: {
        flag: {
          id: 3,
          name: 'flag',
          type: 'STANDARD',
          archived: false,
          defaultEnabled: true,
          environments: {
            env_key: { environmentId: 2, enabled: true, value: 'on', valueAvailable: true },
          },
        },
      },
    });
    expect(result.success).toBe(true);
  });

  it('rejects secrets in flagdoctor config schemas', () => {
    const base = { flagsmith: { project: 1, environment: 'production' } };
    expect(flagdoctorConfigSchema.safeParse(base).success).toBe(true);
    expect(flagdoctorConfigSchema.safeParse({ ...base, token: 'secret' }).success).toBe(false);
    expect(
      flagdoctorConfigSchema.safeParse({
        ...base,
        flagsmith: { ...base.flagsmith, apiKey: 'secret' },
      }).success,
    ).toBe(false);
  });
});
