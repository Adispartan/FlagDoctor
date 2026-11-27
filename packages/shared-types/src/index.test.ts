import { describe, expect, it } from 'vitest';
import {
  confidenceSchema,
  expectedTypeSchema,
  findingOriginSchema,
  flagReferenceSchema,
  flagSnapshotSchema,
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
