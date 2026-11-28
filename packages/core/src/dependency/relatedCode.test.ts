import { describe, expect, it } from 'vitest';
import type { CallGraph } from '../callgraph/buildCallGraph.js';
import { symbolKey, type CallGraphNode } from '../callgraph/types.js';
import { findRelatedCode, flagTerms, splitWords } from './relatedCode.js';

function graphOf(nodes: CallGraphNode[]): CallGraph {
  return {
    nodes: new Map(nodes.map((node) => [symbolKey(node), node])),
    callersOf: new Map(),
    calleesOf: new Map(),
  };
}

const base = 'src/main/java/com/example/intquo';
const graph = graphOf([
  { filePath: `${base}/questions/QuestionController.java`, className: 'QuestionController', functionName: 'getQuestionsByTopic', layer: 'controller' },
  { filePath: `${base}/questions/QuestionRepository.java`, className: 'QuestionRepository', functionName: 'findByTopic', layer: 'repository' },
  { filePath: `${base}/questions/QuestionService.java`, className: 'QuestionService', functionName: 'getAIAnswer', layer: 'service' },
  { filePath: `${base}/users/UserController.java`, className: 'UserController', functionName: 'signUp', layer: 'controller' },
  { filePath: `${base}/users/UserController.java`, className: 'UserController', functionName: 'login', layer: 'controller' },
  { filePath: `${base}/flags/FeatureFlags.java`, className: 'FeatureFlags', functionName: 'isQuestionSearchV2Enabled', layer: 'component' },
]);

describe('flag name terms', () => {
  it('splits camelCase, acronyms and separators', () => {
    expect(splitWords('getAIAnswer')).toEqual(['get', 'ai', 'answer']);
    expect(splitWords('question_search_v2')).toEqual(['question', 'search', 'v2']);
  });

  it('drops flag vocabulary and version tokens, and stems plurals', () => {
    expect(flagTerms('question_search_v2')).toEqual(['question', 'search']);
    expect(flagTerms('interview_create_beta')).toEqual(['interview', 'create']);
    expect(flagTerms('ai_answer_enabled')).toEqual(['ai', 'answer']);
  });
});

describe('findRelatedCode', () => {
  it('finds the feature package for an unwired flag, excluding the flag file itself', () => {
    const related = findRelatedCode('question_search_v2', [`${base}/flags/FeatureFlags.java`], graph);
    const classes = related.map((entry) => entry.className);
    expect(classes).toEqual(
      expect.arrayContaining(['QuestionController', 'QuestionRepository', 'QuestionService']),
    );
    expect(classes).not.toContain('FeatureFlags');
    expect(classes).not.toContain('UserController');
  });

  it('matches a joined identifier such as signUp for a signup flag', () => {
    const related = findRelatedCode('signup_rate_limit', [], graph);
    expect(related[0]).toMatchObject({ className: 'UserController', functions: ['signUp'] });
  });

  it('matches function names, e.g. getAIAnswer for ai_answer_enabled', () => {
    const related = findRelatedCode('ai_answer_enabled', [], graph);
    expect(related[0]).toMatchObject({ className: 'QuestionService', functions: ['getAIAnswer'] });
  });

  it('drops units that only match a generic secondary term when the domain term matches', () => {
    const withJwt = graphOf([
      { filePath: `${base}/interviews/InterviewController.java`, className: 'InterviewController', functionName: 'createInterview', layer: 'controller' },
      { filePath: `${base}/auth/JwtUtil.java`, className: 'JwtUtil', functionName: 'createToken', layer: 'component' },
    ]);
    const classes = findRelatedCode('interview_create_beta', [], withJwt).map((entry) => entry.className);
    expect(classes).toEqual(['InterviewController']);
  });

  it('ranks a class/folder name match above a function-name-only match', () => {
    const mixed = graphOf([
      { filePath: `${base}/questions/Question.java`, className: 'Question', functionName: 'getUser_answer', layer: 'model' },
      { filePath: `${base}/users/User.java`, className: 'User', functionName: 'User', layer: 'model' },
    ]);
    expect(findRelatedCode('new_user_onboarding', [], mixed)[0]?.className).toBe('User');
  });

  it('returns nothing for dynamic flags or without a call graph', () => {
    expect(findRelatedCode(null, [], graph)).toEqual([]);
    expect(findRelatedCode('question_search_v2', [], null)).toEqual([]);
  });
});
