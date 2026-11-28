import { describe, expect, it } from 'vitest';
import type { DependencySite, FlagDependency } from '@flagdoctor/shared-types';
import {
  applyNodeKinds,
  breadcrumbFor,
  buildGalaxy,
  galaxyStats,
  graphNeighbours,
  layoutGalaxy,
  NODE_KINDS,
  projectGalaxy,
  searchDependencies,
  searchResultNodes,
  sharedFileIds,
  tracePath,
} from './galaxy.js';

function site(overrides: Partial<DependencySite> = {}): DependencySite {
  return {
    repository: 'acme/shop',
    filePath: 'src/checkout/service.ts',
    enclosingClass: 'CheckoutService',
    enclosingFunction: 'load',
    line: 12,
    column: 4,
    sdk: 'flagsmith-js-client',
    method: 'getValue',
    expectedType: 'string',
    resolution: 'literal',
    callers: [],
    callees: [],
    flow: [],
    ...overrides,
  };
}

function dependency(flagKey: string, overrides: Partial<FlagDependency> = {}): FlagDependency {
  return {
    flagKey,
    flagName: flagKey,
    status: 'matched',
    sites: [site()],
    files: ['src/checkout/service.ts'],
    classes: ['CheckoutService'],
    functions: ['load'],
    relatedCode: [],
    ...overrides,
  };
}

describe('flag galaxy', () => {
  const dependencies = [
    dependency('checkout_flag'),
    dependency('legacy_banner', {
      status: 'missing',
      sites: [site({ method: 'hasFeature', filePath: 'src/ui/banner.ts', resolution: 'constant' })],
      files: ['src/ui/banner.ts'],
    }),
  ];

  it('builds real nodes and merges shared identities across flags', () => {
    const draft = buildGalaxy([
      dependency('shared_a'),
      dependency('shared_b', { sites: [site({ method: 'hasFeature' })] }),
    ]);
    const ids = Array.from(draft.nodes.keys());
    expect(ids.filter((id) => id === 'file:src/checkout/service.ts')).toHaveLength(1);
    expect(ids.filter((id) => id.startsWith('flag:'))).toHaveLength(2);
    expect(
      Array.from(draft.edges.values()).filter((edge) => edge.relation === 'references'),
    ).toHaveLength(2);
  });

  it('marks name-based related code as inferred call evidence', () => {
    const draft = buildGalaxy([
      dependency('checkout_flag', {
        relatedCode: [
          {
            filePath: 'src/checkout/controller.ts',
            className: 'CheckoutController',
            layer: 'controller',
            matchedTerms: ['checkout'],
            functions: ['handle'],
          },
        ],
      }),
    ]);
    const inferred = Array.from(draft.edges.values()).filter((edge) => edge.inferred);
    expect(inferred).toHaveLength(1);
    expect(inferred[0]?.relation).toBe('inferred');
  });

  it('produces deterministic layouts and stable node identities', () => {
    const draft = buildGalaxy(dependencies);
    const first = layoutGalaxy(draft, 'network');
    const second = layoutGalaxy(draft, 'network');
    expect(first.nodes.map((node) => [node.id, node.x, node.y])).toEqual(
      second.nodes.map((node) => [node.id, node.x, node.y]),
    );
    expect(new Set(first.nodes.map((node) => node.id)).size).toBe(first.nodes.length);
    expect(layoutGalaxy(draft, 'hierarchical').width).toBeGreaterThan(0);
    expect(layoutGalaxy(draft, 'radial', 'flag:checkout_flag').nodes.length).toBe(
      first.nodes.length,
    );
  });

  it('filters node kinds together with their edges', () => {
    const layout = layoutGalaxy(buildGalaxy(dependencies));
    const enabled = Object.fromEntries(NODE_KINDS.map((kind) => [kind, true])) as Record<
      (typeof NODE_KINDS)[number],
      boolean
    >;
    enabled.related = false;
    const filtered = applyNodeKinds(layout, enabled);
    expect(filtered.nodes.some((node) => node.kind === 'related')).toBe(false);
    expect(filtered.edges.some((edge) => edge.inferred)).toBe(false);
  });

  it('searches flags, files and SDK methods while preserving status filtering', () => {
    expect(galaxyStats(dependencies)).toMatchObject({
      flags: 2,
      references: 2,
      files: 2,
      matched: 1,
      missing: 1,
    });
    expect(searchDependencies(dependencies, 'hasFeature', 'all').map((d) => d.flagKey)).toEqual([
      'legacy_banner',
    ]);
    expect(searchDependencies(dependencies, '', 'missing').map((d) => d.flagKey)).toEqual([
      'legacy_banner',
    ]);
    expect(
      graphNeighbours(layoutGalaxy(buildGalaxy(dependencies)), 'flag:checkout_flag').size,
    ).toBeGreaterThan(1);
  });

  it('reveals only flags in the landscape and a focused subgraph on demand', () => {
    const layout = layoutGalaxy(buildGalaxy(dependencies));
    const relations = { direct: true, calls: false, inferred: false, shared: true };
    const landscape = projectGalaxy(layout, {
      level: 'landscape',
      flagKey: null,
      checkId: null,
      expanded: new Set(),
      relations,
    });
    expect(
      landscape.layout.nodes.every((node) => node.kind === 'flag' || node.kind === 'repository'),
    ).toBe(true);
    expect(landscape.hiddenCount).toBeGreaterThan(0);

    const focus = projectGalaxy(layout, {
      level: 'focus',
      flagKey: 'checkout_flag',
      checkId: null,
      expanded: new Set(),
      relations,
    });
    expect(focus.layout.nodes.some((node) => node.id === 'flag:checkout_flag')).toBe(true);
    expect(focus.layout.nodes.some((node) => node.id === 'flag:legacy_banner')).toBe(false);
    expect(focus.hiddenCount).toBeGreaterThan(0);
  });

  it('traces a check path and builds a breadcrumb from real nodes', () => {
    const layout = layoutGalaxy(buildGalaxy(dependencies));
    const check = layout.nodes.find((node) => node.kind === 'check');
    expect(check).toBeDefined();
    const path = tracePath(layout, check!.id, 'flag:checkout_flag');
    expect(path.length).toBeGreaterThanOrEqual(2);
    expect(path[0]?.kind).toBe('check');
    expect(path[path.length - 1]?.id).toBe('flag:checkout_flag');
    expect(breadcrumbFor(layout, check!).map((node) => node.kind)).toEqual([
      'file',
      'function',
      'check',
      'flag',
    ]);
    expect(sharedFileIds(layout).size).toBe(0);
    expect(searchResultNodes(layout, 'getValue').some((node) => node.kind === 'check')).toBe(true);
  });
});
