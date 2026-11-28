import type { FlagDependency } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import { formatDependencyTree } from './dependencyTree.js';

const dependency: FlagDependency = {
  flagKey: 'new_checkout',
  flagName: 'new_checkout',
  status: 'matched',
  sites: [
    {
      repository: null,
      filePath: 'src/checkout/CheckoutController.ts',
      enclosingClass: 'CheckoutController',
      enclosingFunction: 'renderSummary',
      line: 42,
      column: 10,
      sdk: 'flagsmith-js-client',
      method: 'hasFeature',
      expectedType: 'boolean',
      resolution: 'literal',
      callers: [
        {
          filePath: 'src/checkout/CheckoutRouter.ts',
          className: null,
          functionName: 'handleRequest',
          layer: 'controller',
          depth: 1,
        },
      ],
      flow: [],
      callees: [
        {
          filePath: 'src/checkout/CheckoutService.ts',
          className: 'CheckoutService',
          functionName: 'logImpression',
          layer: 'service',
          depth: 1,
        },
      ],
    },
  ],
  files: ['src/checkout/CheckoutController.ts'],
  classes: ['CheckoutController'],
  functions: ['renderSummary'],
  relatedCode: [],
};

describe('formatDependencyTree', () => {
  it('reports an empty state when there are no dependencies', () => {
    expect(formatDependencyTree([])).toContain('No flag dependencies');
  });

  it('renders the flag, file, class and function hierarchy', () => {
    const text = formatDependencyTree([dependency]);
    expect(text).toContain('new_checkout (matched)');
    expect(text).toContain('src/checkout/CheckoutController.ts');
    expect(text).toContain('class CheckoutController');
    expect(text).toContain('function renderSummary()');
    expect(text).toContain('L42');
  });

  it('never prints the raw snippet text', () => {
    expect(formatDependencyTree([dependency])).not.toContain('hasFeature(');
  });

  it('says explicitly when a flagged function has no callers', () => {
    const site = { ...dependency.sites[0]!, callers: [], callees: [] };
    const text = formatDependencyTree([{ ...dependency, sites: [site] }]);
    expect(text).toContain('called by: none found');
  });

  it('renders the caller and callee impact chains', () => {
    const text = formatDependencyTree([dependency]);
    expect(text).toContain('called by:');
    expect(text).toContain('handleRequest() [controller] — src/checkout/CheckoutRouter.ts');
    expect(text).toContain('calls:');
    expect(text).toContain('CheckoutService.logImpression() [service] — src/checkout/CheckoutService.ts');
  });
});
