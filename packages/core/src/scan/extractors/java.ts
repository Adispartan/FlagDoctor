import type { ExpectedType, FlagReference } from '@flagdoctor/shared-types';
import type { Node } from 'web-tree-sitter';
import { buildConstantTable, resolveName, type ConstantTable } from '../constants.js';
import { JAVA_SDK_IMPORTS, JAVA_SDK_METHODS } from '../sdkPatterns.js';
import { buildReference, walk, wrapperByName, type ExtractorContext } from './context.js';

const FLAGS_FACTORIES = new Set(['getEnvironmentFlags', 'getIdentityFlags']);

function invocationName(node: Node): string | null {
  return node.type === 'method_invocation' ? (node.childForFieldName('name')?.text ?? null) : null;
}

function isFlagsFactory(node: Node | null): boolean {
  const name = node ? invocationName(node) : null;
  return name !== null && FLAGS_FACTORIES.has(name);
}

function hasSdkImport(root: Node): boolean {
  let found = false;
  walk(root, (node) => {
    if (node.type === 'import_declaration') {
      const text = node.text;
      if (JAVA_SDK_IMPORTS.some((candidate) => text.includes(candidate))) found = true;
    }
  });
  return found;
}

function flagsVariables(root: Node): Set<string> {
  const names = new Set<string>();
  walk(root, (node) => {
    if (node.type !== 'variable_declarator') return;
    const name = node.childForFieldName('name');
    if (name?.type !== 'identifier') return;
    const declaredType = node.parent?.childForFieldName('type')?.text ?? '';
    if (declaredType.includes('Flags') || isFlagsFactory(node.childForFieldName('value'))) {
      names.add(name.text);
    }
  });
  return names;
}

function declaredTypeOf(node: Node): string {
  let current: Node | null = node.parent;
  while (current) {
    if (current.type === 'local_variable_declaration' || current.type === 'field_declaration') {
      return current.childForFieldName('type')?.text ?? '';
    }
    if (current.type === 'method_declaration' || current.type === 'class_body') break;
    current = current.parent;
  }
  return '';
}

function inferExpectedType(node: Node, method: string): ExpectedType {
  if (method === 'isFeatureEnabled') return 'boolean';
  if (method !== 'getFeatureValue') return 'unknown';
  const declared = declaredTypeOf(node).trim();
  if (/^String$/.test(declared)) return 'string';
  if (/^Boolean$|^boolean$/.test(declared)) return 'boolean';
  if (/^(Integer|int|Long|long|Double|double|Float|float|Number)$/.test(declared)) return 'number';
  return 'unknown';
}

/** AST-only extractor for verified Flagsmith Java SDK calls on Flags instances. */
export function extractJavaReferences(root: Node, context: ExtractorContext): FlagReference[] {
  if (!hasSdkImport(root) && context.wrappers.length === 0) return [];

  const variables = flagsVariables(root);
  const table: ConstantTable = buildConstantTable(root);
  const wrappers = wrapperByName(context);
  const references: FlagReference[] = [];

  walk(root, (node) => {
    if (node.type !== 'method_invocation') return;
    const method = invocationName(node);
    if (!method) return;

    const wrapper = wrappers.get(method);
    const pattern = JAVA_SDK_METHODS[method];
    if (!wrapper && !pattern) return;

    const receiver = node.childForFieldName('object');
    if (
      !wrapper &&
      !(
        (receiver?.type === 'identifier' && variables.has(receiver.text)) ||
        isFlagsFactory(receiver)
      )
    ) {
      return;
    }

    const argumentIndex = wrapper?.argumentIndex ?? 0;
    const nameNode = node.childForFieldName('arguments')?.namedChildren[argumentIndex] ?? null;
    if (!nameNode) return;
    const resolved = resolveName(nameNode, table);
    const sdk = wrapper?.sdk ?? pattern?.sdk ?? 'registered-wrapper';

    references.push(
      buildReference(
        nameNode,
        node,
        context,
        method,
        sdk,
        wrapper?.expectedType ?? inferExpectedType(node, method),
        resolved?.value ?? null,
        resolved ? resolved.resolution : 'dynamic',
      ),
    );
  });

  return references.sort((a, b) => a.line - b.line || a.column - b.column);
}
