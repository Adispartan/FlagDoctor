import type { FlagReference, FlagSnapshot } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import type { CallGraph } from '../callgraph/buildCallGraph.js';
import { symbolKey, type SymbolRef } from '../callgraph/types.js';
import { buildDependencyGraph } from './buildDependencyGraph.js';

function reference(overrides: Partial<FlagReference> = {}): FlagReference {
  return {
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
    enclosingClass: null,
    enclosingFunction: 'renderCheckout',
    ...overrides,
  };
}

const snapshot: FlagSnapshot = {
  project: { id: 1, name: 'demo', uuid: null },
  environment: { id: 1, key: 'env_key', name: 'Production' },
  fetchedAt: '2026-01-01T00:00:00.000Z',
  features: {
    new_checkout: {
      id: 1,
      name: 'new_checkout',
      type: 'STANDARD',
      archived: false,
      defaultEnabled: true,
      environments: {},
    },
    legacy_banner: {
      id: 2,
      name: 'legacy_banner',
      type: 'STANDARD',
      archived: true,
      defaultEnabled: false,
      environments: {},
    },
  },
};

describe('buildDependencyGraph', () => {
  it('groups references by flag and collects distinct files, classes and functions', () => {
    const dependencies = buildDependencyGraph({
      references: [
        reference(),
        reference({
          filePath: 'src/legacyPath.ts',
          enclosingFunction: 'isLegacyEnabled',
          enclosingClass: 'CheckoutController',
          line: 10,
        }),
      ],
      snapshot,
    });

    expect(dependencies).toHaveLength(1);
    expect(dependencies[0]).toMatchObject({
      flagKey: 'new_checkout',
      flagName: 'new_checkout',
      status: 'matched',
      files: ['src/app.ts', 'src/legacyPath.ts'],
      classes: ['CheckoutController'],
      functions: ['isLegacyEnabled', 'renderCheckout'],
    });
    expect(dependencies[0]?.sites).toHaveLength(2);
  });

  it('marks archived and missing flags, and gives each dynamic reference its own entry', () => {
    const dependencies = buildDependencyGraph({
      references: [
        reference({ flagName: 'legacy_banner' }),
        reference({ flagName: 'absent_flag' }),
        reference({ flagName: null, resolution: 'dynamic', filePath: 'src/a.ts', line: 1 }),
        reference({ flagName: null, resolution: 'dynamic', filePath: 'src/b.ts', line: 2 }),
      ],
      snapshot,
    });

    const byKey = new Map(dependencies.map((dependency) => [dependency.flagKey, dependency]));
    expect(byKey.get('legacy_banner')?.status).toBe('archived');
    expect(byKey.get('absent_flag')?.status).toBe('missing');
    expect(dependencies.filter((dependency) => dependency.status === 'dynamic')).toHaveLength(2);
  });

  it('reports unknown status when no snapshot is available', () => {
    const dependencies = buildDependencyGraph({ references: [reference()], snapshot: null });
    expect(dependencies[0]?.status).toBe('unknown');
  });

  it('attaches caller/callee impact chains from the call graph when enclosingFunction is known', () => {
    const caller: SymbolRef = {
      filePath: 'src/CheckoutController.ts',
      className: 'CheckoutController',
      functionName: 'submit',
    };
    const target: SymbolRef = { filePath: 'src/app.ts', className: null, functionName: 'renderCheckout' };
    const callGraph: CallGraph = {
      nodes: new Map([
        [symbolKey(target), { ...target, layer: 'other' }],
        [symbolKey(caller), { ...caller, layer: 'controller' }],
      ]),
      callersOf: new Map([[symbolKey(target), new Set([symbolKey(caller)])]]),
      calleesOf: new Map([[symbolKey(caller), new Set([symbolKey(target)])]]),
    };

    const dependencies = buildDependencyGraph({ references: [reference()], snapshot, callGraph });
    const site = dependencies[0]?.sites[0];
    expect(site?.callers).toContainEqual(
      expect.objectContaining({ className: 'CheckoutController', functionName: 'submit', depth: 1 }),
    );
    expect(site?.callees).toEqual([]);
  });

  it('skips impact chains for a module-scope reference with no enclosing function', () => {
    const dependencies = buildDependencyGraph({
      references: [reference({ enclosingFunction: null })],
      snapshot,
      callGraph: { nodes: new Map(), callersOf: new Map(), calleesOf: new Map() },
    });
    expect(dependencies[0]?.sites[0]?.callers).toEqual([]);
    expect(dependencies[0]?.sites[0]?.callees).toEqual([]);
  });
});
