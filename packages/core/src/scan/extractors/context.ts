import type { ExpectedType, FlagReference, WrapperDefinition } from '@flagdoctor/shared-types';
import type { Node } from 'web-tree-sitter';
import { makeSnippet, positionOf } from '../constants.js';

export interface ExtractorContext {
  readonly repository: string | null;
  readonly filePath: string;
  readonly commit: string | null;
  readonly wrappers: readonly WrapperDefinition[];
}

export function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const child of node.namedChildren) walk(child, visit);
}

export function buildReference(
  nameNode: Node,
  callNode: Node,
  context: ExtractorContext,
  method: string,
  sdk: string,
  expectedType: ExpectedType,
  flagName: string | null,
  resolution: 'literal' | 'constant' | 'dynamic' | 'llm',
): FlagReference {
  const { line, column } = positionOf(nameNode);
  return {
    flagName,
    resolution,
    expectedType,
    repository: context.repository,
    filePath: context.filePath,
    line,
    column,
    sdk,
    method,
    snippet: makeSnippet(callNode.text),
    commit: context.commit,
  };
}

export function wrapperByName(context: ExtractorContext): Map<string, WrapperDefinition> {
  return new Map(context.wrappers.map((wrapper) => [wrapper.name, wrapper]));
}
