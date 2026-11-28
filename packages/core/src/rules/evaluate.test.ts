import { describe, expect, it } from 'vitest';
import { evaluateFindings, type FlagReference, type FlagSnapshot } from '@flagdoctor/core';

const snapshot: FlagSnapshot = {
  project: { id: 1, name: 'demo', uuid: null },
  environment: { id: 2, key: 'env_key', name: 'Production' },
  fetchedAt: '2026-11-27T00:00:00.000Z',
  features: {
    present: {
      id: 10,
      name: 'present',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: true, valueAvailable: true },
      },
    },
    archived_flag: {
      id: 11,
      name: 'archived_flag',
      type: 'STANDARD',
      archived: true,
      defaultEnabled: false,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: false, valueAvailable: true },
      },
    },
    disabled_flag: {
      id: 12,
      name: 'disabled_flag',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: false,
      environments: {
        env_key: { environmentId: 2, enabled: false, value: true, valueAvailable: true },
      },
    },
    numeric_value: {
      id: 13,
      name: 'numeric_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: true, valueAvailable: true },
      },
    },
    string_number: {
      id: 14,
      name: 'string_number',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: '12', valueAvailable: true },
      },
    },
    bool_string_value: {
      id: 15,
      name: 'bool_string_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: 'false', valueAvailable: true },
      },
    },
    bool_number_value: {
      id: 16,
      name: 'bool_number_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: 42, valueAvailable: true },
      },
    },
    bool_json_value: {
      id: 17,
      name: 'bool_json_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: {
          environmentId: 2,
          enabled: true,
          value: { colour: 'blue' },
          valueAvailable: true,
        },
      },
    },
    null_value: {
      id: 18,
      name: 'null_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, value: null, valueAvailable: true },
      },
    },
    unavailable_value: {
      id: 19,
      name: 'unavailable_value',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {
        env_key: { environmentId: 2, enabled: true, valueAvailable: false },
      },
    },
  },
};

function reference(
  flagName: string | null,
  expectedType: FlagReference['expectedType'] = 'boolean',
  options: Partial<FlagReference> = {},
): FlagReference {
  return {
    flagName,
    resolution: flagName === null ? 'dynamic' : 'literal',
    expectedType,
    repository: null,
    filePath: 'src/app.ts',
    line: 3,
    column: 12,
    sdk: 'flagsmith-js-client',
    method: 'hasFeature',
    snippet: 'flagsmith.hasFeature(...)',
    commit: null,
    enclosingClass: null,
    enclosingFunction: null,
    ...options,
  };
}

function evaluate(references: FlagReference[]) {
  return evaluateFindings({ references, snapshot, environment: 'Production' });
}

describe('FD001 missing flag', () => {
  it('emits a high-confidence error with a close-name suggestion', () => {
    const findings = evaluate([reference('presentt')]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'FD001',
      severity: 'error',
      confidence: 'high',
      flagName: 'presentt',
      line: 3,
      column: 12,
      origin: 'snapshot',
      environment: 'Production',
    });
    expect(findings[0]?.suggestion).toContain('present');
  });

  it('does not report a present flag', () => {
    expect(evaluate([reference('present')])).toEqual([]);
  });

  it('does not report dynamic references as missing', () => {
    const findings = evaluate([reference(null)]);
    expect(findings.map((finding) => finding.ruleId)).toEqual(['FD006']);
  });
});

describe('FD002 archived flag', () => {
  it('reports an archived flag that is still referenced', () => {
    const findings = evaluate([reference('archived_flag')]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'FD002',
      severity: 'error',
      confidence: 'high',
      flagName: 'archived_flag',
    });
  });

  it('does not report active flags', () => {
    expect(evaluate([reference('present')]).some((finding) => finding.ruleId === 'FD002')).toBe(
      false,
    );
  });
});

describe('FD004 type mismatch', () => {
  it('reports a warning when the value type is demonstrably incompatible', () => {
    const findings = evaluate([reference('numeric_value', 'number', { method: 'getValue' })]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'FD004',
      severity: 'warning',
      confidence: 'high',
      flagName: 'numeric_value',
    });
  });

  it('omits findings for convertible or unknown values', () => {
    expect(evaluate([reference('string_number', 'number', { method: 'getValue' })])).toEqual([]);
    expect(evaluate([reference('present', 'unknown')])).toEqual([]);
  });

  it('never reports disabled flags as errors', () => {
    const findings = evaluate([reference('disabled_flag', 'number', { method: 'getValue' })]);
    expect(findings.every((finding) => finding.severity !== 'error')).toBe(true);
  });

  it('is eligible for Java getFeatureValue but not for getFlag', () => {
    const javaValue = reference('numeric_value', 'number', {
      method: 'getFeatureValue',
      sdk: 'flagsmith-java-client',
    });
    expect(evaluate([javaValue]).map((finding) => finding.ruleId)).toContain('FD004');

    const javaFlag = reference('numeric_value', 'number', {
      method: 'getFlag',
      sdk: 'flagsmith-java-client',
    });
    expect(evaluate([javaFlag]).map((finding) => finding.ruleId)).not.toContain('FD004');
  });

  it('ignores null and unavailable values conservatively', () => {
    const refs = [
      reference('null_value', 'boolean', { method: 'getValue' }),
      reference('unavailable_value', 'boolean', { method: 'getValue' }),
    ];
    expect(evaluate(refs).map((finding) => finding.ruleId)).not.toContain('FD004');
  });

  it('never emits FD004 for enabled-state checks with string, number or JSON values', () => {
    const flags = ['bool_string_value', 'bool_number_value', 'bool_json_value'];
    const jsReferences = flags.map((name) =>
      reference(name, 'boolean', { method: 'hasFeature', sdk: 'flagsmith-js-client' }),
    );
    const javaReferences = flags.map((name) =>
      reference(name, 'boolean', {
        method: 'isFeatureEnabled',
        sdk: 'flagsmith-java-client',
      }),
    );
    expect(evaluate(jsReferences).map((finding) => finding.ruleId)).not.toContain('FD004');
    expect(evaluate(javaReferences).map((finding) => finding.ruleId)).not.toContain('FD004');
  });

  it('never emits FD004 for unknown or ambiguous method semantics', () => {
    const ambiguous = reference('numeric_value', 'number', {
      method: 'customWrapper',
      sdk: 'registered-wrapper',
    });
    expect(evaluate([ambiguous]).map((finding) => finding.ruleId)).not.toContain('FD004');
  });

  it('never emits FD004 for registered wrappers named after built-in value methods', () => {
    const wrappers = [
      reference('numeric_value', 'number', { method: 'getValue', sdk: 'registered-wrapper' }),
      reference('numeric_value', 'number', { method: 'getFeatureValue', sdk: 'custom-wrapper' }),
    ];
    expect(evaluate(wrappers).map((finding) => finding.ruleId)).not.toContain('FD004');
  });

  it('never emits FD004 for a built-in SDK identity with the wrong built-in method', () => {
    const mismatched = [
      reference('numeric_value', 'number', {
        method: 'getFeatureValue',
        sdk: 'flagsmith-js-client',
      }),
      reference('numeric_value', 'number', {
        method: 'getValue',
        sdk: 'flagsmith-java-client',
      }),
    ];
    expect(evaluate(mismatched).map((finding) => finding.ruleId)).not.toContain('FD004');
  });
});

describe('FD006 dynamic reference', () => {
  it('is informational with a null flag name and never an error', () => {
    const findings = evaluate([reference(null, 'boolean')]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'FD006',
      severity: 'info',
      confidence: 'low',
      flagName: null,
      origin: 'ast',
    });
  });

  it('produces stable ids for identical findings', () => {
    const first = evaluate([reference(null)])[0]?.id;
    const second = evaluate([reference(null)])[0]?.id;
    expect(first).toBe(second);
  });
});
