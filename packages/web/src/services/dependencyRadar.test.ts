import type { FlagDependency, ImpactNode } from '@flagdoctor/shared-types';
import { describe, expect, it } from 'vitest';
import { buildDependencyRadar, neighbours } from './dependencyRadar.js';

const FLAG_FN = 'src/flags/FeatureFlags.java#FeatureFlags#isAiAnswerEnabled';
const SERVICE_FN = 'src/QuestionService.java#QuestionService#ask';

function node(
  overrides: Partial<ImpactNode> & Pick<ImpactNode, 'className' | 'functionName'>,
): ImpactNode {
  return {
    filePath: `src/${overrides.className ?? 'util'}.java`,
    layer: 'other',
    depth: 1,
    ...overrides,
  };
}

const dependency: FlagDependency = {
  flagKey: 'ai_answer_enabled',
  flagName: 'ai_answer_enabled',
  status: 'matched',
  files: ['src/flags/FeatureFlags.java'],
  classes: ['FeatureFlags'],
  functions: ['isAiAnswerEnabled'],
  relatedCode: [
    {
      filePath: 'src/Question.java',
      className: 'Question',
      layer: 'model',
      matchedTerms: ['answer'],
      functions: ['getAnswer'],
    },
  ],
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
        node({
          className: 'QuestionService',
          functionName: 'ask',
          layer: 'service',
          depth: 1,
          filePath: 'src/QuestionService.java',
          via: FLAG_FN,
        }),
        node({
          className: 'QuestionController',
          functionName: 'handle',
          layer: 'controller',
          depth: 2,
          filePath: 'src/QuestionController.java',
          via: SERVICE_FN,
        }),
      ],
      flow: [
        node({
          className: 'QuestionRepository',
          functionName: 'save',
          layer: 'repository',
          depth: 1,
          filePath: 'src/QuestionRepository.java',
          via: SERVICE_FN,
        }),
      ],
      callees: [],
    },
  ],
};

const other: FlagDependency = {
  ...dependency,
  flagKey: 'legacy_banner',
  flagName: 'legacy_banner',
  status: 'archived',
  relatedCode: [],
  sites: [{ ...dependency.sites[0]!, enclosingFunction: 'isBannerOn', callers: [], flow: [] }],
};

const byId = (layout: ReturnType<typeof buildDependencyRadar>) =>
  new Map(layout.nodes.map((entry) => [entry.id, entry]));

describe('buildDependencyRadar', () => {
  it('draws the whole chain for a focused flag, left to right', () => {
    const layout = buildDependencyRadar([dependency, other], { focus: 'ai_answer_enabled' });
    const nodes = byId(layout);
    const controller = nodes.get(`caller:src/QuestionController.java#QuestionController#handle`)!;
    const service = nodes.get(`caller:src/QuestionService.java#QuestionService#ask`)!;
    const fn = nodes.get(`function:${FLAG_FN}`)!;
    const flag = nodes.get('flag:ai_answer_enabled')!;
    const related = nodes.get('related:src/Question.java#Question')!;

    expect(controller.x).toBeLessThan(service.x);
    expect(service.x).toBeLessThan(fn.x);
    expect(fn.x).toBeLessThan(flag.x);
    expect(flag.x).toBeLessThan(related.x);
    expect(nodes.has('flag:legacy_banner')).toBe(false);
    expect(flag).toMatchObject({ kind: 'flag', status: 'matched' });
    expect(controller.layer).toBe('controller');
  });

  it('links each caller to the node it was reached from, not just to the flag function', () => {
    const { edges } = buildDependencyRadar([dependency], { focus: 'ai_answer_enabled' });
    const pairs = edges.map((edge) => `${edge.source} -> ${edge.target}`);
    expect(pairs).toContain(
      `caller:src/QuestionService.java#QuestionService#ask -> function:${FLAG_FN}`,
    );
    expect(pairs).toContain(
      'caller:src/QuestionController.java#QuestionController#handle -> caller:src/QuestionService.java#QuestionService#ask',
    );
    expect(pairs).toContain(`function:${FLAG_FN} -> flag:ai_answer_enabled`);
    // The repository is reached through the service, so it hangs off the service.
    expect(pairs).toContain(
      'caller:src/QuestionService.java#QuestionService#ask -> flow:src/QuestionRepository.java#QuestionRepository#save',
    );
  });

  it('marks name-based related code as inferred, never as a call', () => {
    const { edges } = buildDependencyRadar([dependency], { focus: 'ai_answer_enabled' });
    const inferred = edges.filter((edge) => edge.inferred);
    expect(inferred).toHaveLength(1);
    expect(inferred[0]).toMatchObject({
      source: 'flag:ai_answer_enabled',
      target: 'related:src/Question.java#Question',
    });
    expect(edges.filter((edge) => !edge.inferred && edge.target.startsWith('related:'))).toEqual(
      [],
    );
  });

  it('keeps the overview small: every flag, nearest callers only', () => {
    const layout = buildDependencyRadar([dependency, other]);
    const kinds = layout.nodes.map((entry) => entry.kind);
    expect(kinds.filter((kind) => kind === 'flag')).toHaveLength(2);
    expect(kinds).not.toContain('flow');
    expect(kinds).not.toContain('related');
    expect(layout.nodes.some((entry) => entry.label === 'QuestionController.handle()')).toBe(false);
    expect(layout.nodes.some((entry) => entry.label === 'QuestionService.ask()')).toBe(true);
  });

  it('shares one node when two flags are checked in the same function', () => {
    const twin: FlagDependency = {
      ...other,
      sites: [{ ...other.sites[0]!, enclosingFunction: 'isAiAnswerEnabled' }],
    };
    const layout = buildDependencyRadar([dependency, twin]);
    expect(layout.nodes.filter((entry) => entry.kind === 'function')).toHaveLength(1);
  });

  it('falls back to depth order for older reports without via', () => {
    const legacy: FlagDependency = {
      ...dependency,
      sites: [
        {
          ...dependency.sites[0]!,
          callers: dependency.sites[0]!.callers.map((caller) => ({ ...caller, via: undefined })),
        },
      ],
    };
    const { edges } = buildDependencyRadar([legacy], { focus: 'ai_answer_enabled' });
    const pairs = edges.map((edge) => `${edge.source} -> ${edge.target}`);
    expect(pairs).toContain(
      'caller:src/QuestionController.java#QuestionController#handle -> caller:src/QuestionService.java#QuestionService#ask',
    );
  });

  it('lays nodes out inside the reported size and handles an empty list', () => {
    const layout = buildDependencyRadar([dependency], { focus: 'ai_answer_enabled' });
    for (const entry of layout.nodes) {
      expect(entry.x).toBeGreaterThanOrEqual(0);
      expect(entry.y).toBeGreaterThanOrEqual(0);
      expect(entry.x).toBeLessThan(layout.width);
      expect(entry.y).toBeLessThan(layout.height);
    }
    expect(buildDependencyRadar([]).nodes).toEqual([]);
  });

  it('finds neighbours for hover highlighting', () => {
    const layout = buildDependencyRadar([dependency], { focus: 'ai_answer_enabled' });
    const related = neighbours(layout, 'flag:ai_answer_enabled');
    expect(related.has(`function:${FLAG_FN}`)).toBe(true);
    expect(related.has('related:src/Question.java#Question')).toBe(true);
  });
});
