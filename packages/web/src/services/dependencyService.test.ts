import type { DependencySite, FlagDependency } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import { filterDependencies, groupSitesByFile } from './dependencyService.js';

function site(overrides: Partial<DependencySite> = {}): DependencySite {
  return {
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
    callers: [],
    callees: [],
    flow: [],
    ...overrides,
  };
}

describe('groupSitesByFile', () => {
  it('groups sites by file then by enclosing class', () => {
    const groups = groupSitesByFile([
      site(),
      site({ filePath: 'src/ui.ts', enclosingClass: 'Banner', enclosingFunction: 'render' }),
      site({ filePath: 'src/ui.ts', enclosingClass: 'Banner', enclosingFunction: 'renderSmall' }),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]?.filePath).toBe('src/app.ts');
    expect(groups[1]?.filePath).toBe('src/ui.ts');
    expect(groups[1]?.classGroups.get('Banner')).toHaveLength(2);
  });
});

describe('filterDependencies', () => {
  const dependencies: FlagDependency[] = [
    {
      flagKey: 'new_checkout',
      flagName: 'new_checkout',
      status: 'matched',
      sites: [site()],
      files: ['src/app.ts'],
      classes: [],
      functions: ['renderCheckout'],
      relatedCode: [],
    },
    {
      flagKey: 'legacy_banner',
      flagName: 'legacy_banner',
      status: 'archived',
      sites: [site({ filePath: 'src/ui.ts', enclosingClass: 'Banner' })],
      files: ['src/ui.ts'],
      classes: ['Banner'],
      functions: ['renderCheckout'],
      relatedCode: [],
    },
  ];

  it('filters by status', () => {
    expect(filterDependencies(dependencies, { status: 'archived' })).toHaveLength(1);
  });

  it('filters by a case-insensitive text query across flag, file and symbol names', () => {
    expect(filterDependencies(dependencies, { query: 'banner' })).toHaveLength(1);
    expect(filterDependencies(dependencies, { query: 'renderCheckout' })).toHaveLength(2);
    expect(filterDependencies(dependencies, { query: 'nonexistent' })).toHaveLength(0);
  });
});
