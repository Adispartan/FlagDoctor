import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LocalProvider, scanSources, type SourceProvider } from '@flagdoctor/core';

function fixturePath(language: string): string {
  return fileURLToPath(new URL(`../../test/fixtures/scanner/${language}/`, import.meta.url));
}

function positionIn(source: string, needle: string): { line: number; column: number } {
  const index = source.indexOf(needle);
  if (index < 0) throw new Error(`Fixture marker not found: ${needle}`);
  const before = source.slice(0, index);
  const lines = before.split('\n');
  return { line: lines.length, column: lines[lines.length - 1]!.length + 1 };
}

describe('scanSources — JavaScript', () => {
  it('extracts literal, constant and dynamic references with exact positions', async () => {
    const root = fixturePath('js');
    const source = await readFile(`${root}basic.js`, 'utf8');
    const result = await scanSources({
      provider: new LocalProvider({ root, include: ['basic.js'] }),
    });

    expect(result.references.map((reference) => reference.flagName)).toEqual([
      'literal_checkout',
      'banner_size',
      'constant_checkout',
      null,
    ]);
    expect(result.references.map((reference) => reference.resolution)).toEqual([
      'literal',
      'literal',
      'constant',
      'dynamic',
    ]);
    expect(result.references.map((reference) => reference.expectedType)).toEqual([
      'boolean',
      'unknown',
      'boolean',
      'boolean',
    ]);
    expect(result.references.every((reference) => reference.sdk === 'flagsmith-js-client')).toBe(
      true,
    );
    expect(result.references.map((reference) => reference.method)).toEqual([
      'hasFeature',
      'getValue',
      'hasFeature',
      'hasFeature',
    ]);

    const expected = positionIn(source, "'literal_checkout'");
    expect(result.references[0]).toMatchObject({
      filePath: 'basic.js',
      line: expected.line,
      column: expected.column,
      repository: null,
      commit: null,
    });
    expect(result.references[0]?.snippet.length).toBeLessThanOrEqual(160);
    expect(
      result.references.every(
        (reference) => reference.enclosingFunction === 'evaluate' && reference.enclosingClass === null,
      ),
    ).toBe(true);
    expect(result.diagnostics).toEqual([]);
    expect(result.references.some((reference) => reference.flagName === 'unrelated_call')).toBe(
      false,
    );
    expect(result.references.some((reference) => reference.flagName === 'comment_only_flag')).toBe(
      false,
    );
    expect(result.references.some((reference) => reference.flagName === 'string_only_flag')).toBe(
      false,
    );
  });
});

describe('scanSources — TypeScript', () => {
  it('infers types from annotations and json option, and honours as-const constants', async () => {
    const result = await scanSources({ provider: new LocalProvider({ root: fixturePath('ts') }) });

    expect(
      result.references.map((reference) => [reference.flagName, reference.expectedType]),
    ).toEqual([
      ['font_size', 'number'],
      ['json_config', 'json'],
      ['typed_flag', 'boolean'],
      [null, 'string'],
    ]);
    expect(result.references[2]?.resolution).toBe('constant');
    expect(result.references[3]?.resolution).toBe('dynamic');
  });
});

describe('scanSources — Java', () => {
  it('recognises only verified Flags methods on Flagsmith-backed receivers', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['Demo.java'] }),
    });

    expect(result.references.map((reference) => reference.flagName)).toEqual([
      'java_literal_flag',
      'java_constant_flag',
      null,
      'chained_flag',
    ]);
    expect(result.references.map((reference) => reference.expectedType)).toEqual([
      'boolean',
      'string',
      'boolean',
      'boolean',
    ]);
    expect(result.references[1]?.resolution).toBe('constant');
    expect(result.references.every((reference) => reference.sdk === 'flagsmith-java-client')).toBe(
      true,
    );
    expect(
      result.references.some((reference) => reference.flagName === 'unrelated_java_call'),
    ).toBe(false);
    expect(
      result.references.every(
        (reference) => reference.enclosingFunction === 'run' && reference.enclosingClass === 'Demo',
      ),
    ).toBe(true);
  });
});

describe('scanSources — constant hardening', () => {
  it('resolves only const values and never let, var, reassigned or shadowed names', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('js'), include: ['mutable.js'] }),
    });

    expect(result.references.map((reference) => reference.flagName)).toEqual([
      null,
      'const_flag',
      null,
      null,
      null,
      'const_flag',
      null,
      null,
      null,
    ]);
    expect(result.references.map((reference) => reference.resolution)).toEqual([
      'dynamic',
      'constant',
      'dynamic',
      'dynamic',
      'dynamic',
      'constant',
      'dynamic',
      'dynamic',
      'dynamic',
    ]);
    for (const rejected of [
      'let_initial',
      'var_initial',
      'before_reassign',
      'after_reassign',
      'outer_shadow',
    ]) {
      expect(result.references.some((reference) => reference.flagName === rejected)).toBe(false);
    }
  });
});

describe('scanSources — Java receiver hardening', () => {
  it('accepts only genuine Flags receivers from exact Flagsmith imports', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['ReceiverTypes.java'] }),
    });

    expect(result.references.map((reference) => reference.flagName)).toEqual([
      'valid_flag',
      'chained_valid_flag',
      'final_local_flag',
      null,
    ]);
    expect(result.references[2]?.resolution).toBe('constant');
    expect(result.references[3]?.resolution).toBe('dynamic');
    for (const rejected of [
      'custom_flags_flag',
      'feature_flags_flag',
      'fake_factory_flag',
      'mutable_java_flag',
    ]) {
      expect(result.references.some((reference) => reference.flagName === rejected)).toBe(false);
    }
  });

  it('ignores SDK-looking calls when the exact Flags import is absent', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['NoSdkImport.java'] }),
    });
    expect(result.references).toEqual([]);
  });
});

describe('scanSources — Java import and scope hardening', () => {
  it('resolves injected Flags instances when only Flags is imported', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['OnlyFlagsImport.java'] }),
    });
    expect(new Set(result.references.map((reference) => reference.flagName))).toEqual(
      new Set(['only_flags_import_flag', 'only_flags_value_flag']),
    );
    expect(result.references.every((reference) => reference.sdk === 'flagsmith-java-client')).toBe(
      true,
    );
  });

  it('resolves client factory chains and assignments when only FlagsmithClient is imported', async () => {
    const result = await scanSources({
      provider: new LocalProvider({
        root: fixturePath('java'),
        include: ['OnlyClientImport.java'],
      }),
    });
    expect(new Set(result.references.map((reference) => reference.flagName))).toEqual(
      new Set(['only_client_chain_flag', 'only_client_assigned_flag']),
    );
  });

  it('keeps explicitly registered wrappers independent of SDK imports', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['NoSdkImport.java'] }),
      wrappers: [
        {
          name: 'isFeatureEnabled',
          argumentIndex: 0,
          expectedType: 'boolean',
          sdk: 'custom-wrapper',
        },
      ],
    });
    expect(result.references).toHaveLength(2);
    expect(result.references.every((reference) => reference.sdk === 'custom-wrapper')).toBe(true);
  });

  it('resolves fields, parameters and locals by lexical scope, never by name alone', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('java'), include: ['ScopeShadowing.java'] }),
    });
    expect(new Set(result.references.map((reference) => reference.flagName))).toEqual(
      new Set(['field_flag', 'scoped_real_flag', 'client_a_flag']),
    );
    for (const rejected of ['scoped_unrelated_flag', 'shadowed_field_flag', 'client_b_flag']) {
      expect(result.references.some((reference) => reference.flagName === rejected)).toBe(false);
    }
  });
});

describe('scanSources — safety and diagnostics', () => {
  it('reports malformed files as diagnostics without aborting the scan', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('malformed') }),
    });

    expect(result.diagnostics.length).toBeGreaterThanOrEqual(2);
    expect(result.diagnostics.every((diagnostic) => diagnostic.kind === 'parse_error')).toBe(true);
    expect(result.diagnostics.some((diagnostic) => diagnostic.filePath === 'broken.js')).toBe(true);
    expect(result.diagnostics.some((diagnostic) => diagnostic.filePath === 'Broken.java')).toBe(
      true,
    );
  });

  it('ignores unrelated methods when no SDK import or wrapper is registered', async () => {
    const root = fixturePath('unrelated');
    const plain = await scanSources({ provider: new LocalProvider({ root }) });
    expect(plain.references).toEqual([]);

    const withWrapper = await scanSources({
      provider: new LocalProvider({ root }),
      wrappers: [
        { name: 'hasFeature', argumentIndex: 0, expectedType: 'json', sdk: 'custom-wrapper' },
      ],
    });
    expect(withWrapper.references).toHaveLength(1);
    expect(withWrapper.references[0]).toMatchObject({
      flagName: 'unrelated_service_flag',
      resolution: 'literal',
      expectedType: 'json',
      sdk: 'custom-wrapper',
      method: 'hasFeature',
    });
  });

  it('honours cancellation and rejects invalid wrapper definitions', async () => {
    const aborted = await scanSources({
      provider: new LocalProvider({ root: fixturePath('js') }),
      signal: AbortSignal.abort(),
    });
    expect(aborted.references).toEqual([]);
    expect(aborted.scannedFiles).toBe(0);

    await expect(
      scanSources({
        provider: new LocalProvider({ root: fixturePath('js') }),
        wrappers: [{ name: 'x', argumentIndex: -1, expectedType: 'boolean' }],
      }),
    ).rejects.toThrow();
  });

  it('applies file-count guardrails', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('js') }),
      maxFiles: 0,
    });
    expect(result.references).toEqual([]);
    expect(result.scannedFiles).toBe(0);
    expect(result.skippedFiles).toBeGreaterThan(0);
  });

  it('reports read errors as file-level diagnostics without aborting', async () => {
    const provider: SourceProvider = {
      rootPath: '/virtual',
      listFiles: async () => [
        { relativePath: 'bad.ts', sizeBytes: 10, extension: '.ts', modifiedAt: null },
      ],
      readFile: async () => {
        throw new Error('simulated read failure');
      },
    };
    const result = await scanSources({ provider });
    expect(result.references).toEqual([]);
    expect(result.diagnostics).toMatchObject([{ kind: 'read_error', filePath: 'bad.ts' }]);
  });

  it('provides repository and commit metadata on every reference', async () => {
    const result = await scanSources({
      provider: new LocalProvider({ root: fixturePath('js') }),
      repository: 'acme/web',
      commit: 'abc123',
    });
    expect(result.references.length).toBeGreaterThan(0);
    expect(
      result.references.every(
        (reference) => reference.repository === 'acme/web' && reference.commit === 'abc123',
      ),
    ).toBe(true);
  });
});
