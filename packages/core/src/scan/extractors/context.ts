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

/** Nearest strict ancestor of `node` whose type is in `types`, or null. */
export function nearestAncestor(node: Node, types: ReadonlySet<string>): Node | null {
  let current: Node | null = node.parent;
  while (current) {
    if (types.has(current.type)) return current;
    current = current.parent;
  }
  return null;
}

export interface EnclosingScope {
  readonly enclosingClass: string | null;
  readonly enclosingFunction: string | null;
}

export const JS_FUNCTION_TYPES = new Set([
  'function_declaration',
  'generator_function_declaration',
  'function_expression',
  'generator_function',
  'arrow_function',
  'method_definition',
]);
export const JS_CLASS_TYPES = new Set(['class_declaration', 'class']);

/** Best-effort name for a JS/TS function-like node, including anonymous assignments. */
export function jsFunctionName(node: Node): string | null {
  const direct = node.childForFieldName('name');
  if (direct) return direct.text;

  const parent = node.parent;
  if (parent?.type === 'variable_declarator') {
    const name = parent.childForFieldName('name');
    if (name) return name.text;
  }
  if (parent?.type === 'pair') {
    const key = parent.childForFieldName('key');
    if (key) return key.text.replace(/^['"]|['"]$/g, '');
  }
  if (parent?.type === 'assignment_expression') {
    const left = parent.childForFieldName('left');
    if (left) return left.text;
  }
  if (parent?.type === 'property_identifier') return parent.text;
  return '(anonymous)';
}

export function jsClassName(node: Node): string | null {
  return node.childForFieldName('name')?.text ?? null;
}

/**
 * The function/class a node sits in. Shared by the flag extractor and the
 * call-graph builder so a flag's dependency site and its call-graph node
 * always resolve to the same (filePath, class, function) identity.
 */
export function jsEnclosingScope(node: Node): EnclosingScope {
  const functionNode = nearestAncestor(node, JS_FUNCTION_TYPES);
  const classNode = nearestAncestor(node, JS_CLASS_TYPES);
  return {
    enclosingFunction: functionNode ? jsFunctionName(functionNode) : null,
    enclosingClass: classNode ? jsClassName(classNode) : null,
  };
}

export const JAVA_FUNCTION_TYPES = new Set(['method_declaration', 'constructor_declaration']);
export const JAVA_CLASS_TYPES = new Set([
  'class_declaration',
  'interface_declaration',
  'enum_declaration',
  'record_declaration',
]);

export function javaEnclosingScope(node: Node): EnclosingScope {
  const functionNode = nearestAncestor(node, JAVA_FUNCTION_TYPES);
  const classNode = nearestAncestor(node, JAVA_CLASS_TYPES);
  return {
    enclosingFunction: functionNode?.childForFieldName('name')?.text ?? null,
    enclosingClass: classNode?.childForFieldName('name')?.text ?? null,
  };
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
  scope: EnclosingScope = { enclosingClass: null, enclosingFunction: null },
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
    enclosingClass: scope.enclosingClass,
    enclosingFunction: scope.enclosingFunction,
  };
}

export function wrapperByName(context: ExtractorContext): Map<string, WrapperDefinition> {
  return new Map(context.wrappers.map((wrapper) => [wrapper.name, wrapper]));
}
