import type { ExpectedType, FlagReference } from '@flagdoctor/shared-types';
import type { Node } from 'web-tree-sitter';
import {
  buildConstantTable,
  literalString,
  resolveName,
  type ConstantTable,
} from '../constants.js';
import { JS_SDK_IMPORTS, JS_SDK_METHODS, type SdkMethod } from '../sdkPatterns.js';
import {
  buildReference,
  jsEnclosingScope,
  walk,
  wrapperByName,
  type ExtractorContext,
} from './context.js';

function collectIdentifiers(node: Node, into: Set<string>): void {
  if (node.type === 'identifier') into.add(node.text);
  for (const child of node.namedChildren) collectIdentifiers(child, into);
}

function enclosingDeclarator(node: Node): Node | null {
  let current: Node | null = node.parent;
  while (current) {
    if (current.type === 'variable_declarator') return current;
    if (current.type === 'program' || current.type === 'statement_block') return null;
    current = current.parent;
  }
  return null;
}

function sdkBindings(root: Node): { receivers: Set<string>; factories: Set<string> } {
  const receivers = new Set<string>();
  const factories = new Set<string>();
  const identifiers = new Set<string>();

  walk(root, (node) => {
    if (node.type === 'import_statement') {
      const source = literalString(node.childForFieldName('source') ?? null);
      if (source && (JS_SDK_IMPORTS as readonly string[]).includes(source)) {
        identifiers.clear();
        const clause = node.namedChildren.find((child) => child.type === 'import_clause');
        if (clause) collectIdentifiers(clause, identifiers);
        for (const name of identifiers) {
          if (name === 'createFlagsmithInstance') factories.add(name);
          else receivers.add(name);
        }
      }
    }

    if (node.type === 'call_expression') {
      const fn = node.childForFieldName('function');
      const firstArgument = node.childForFieldName('arguments')?.namedChildren[0] ?? null;
      const source = literalString(firstArgument);
      const isRequire =
        fn?.type === 'identifier' &&
        fn.text === 'require' &&
        source !== null &&
        (JS_SDK_IMPORTS as readonly string[]).includes(source);
      const isFactory = fn?.type === 'identifier' && factories.has(fn.text);
      if (isRequire || isFactory) {
        const nameNode = enclosingDeclarator(node)?.childForFieldName('name');
        if (nameNode?.type === 'identifier') receivers.add(nameNode.text);
      }
    }
  });

  return { receivers, factories };
}

function inferExpectedType(
  call: Node,
  method: string,
  pattern: SdkMethod,
  wrappers: Map<string, { expectedType: ExpectedType }>,
): ExpectedType {
  const wrapper = wrappers.get(method);
  if (wrapper) return wrapper.expectedType;
  if (method === 'hasFeature') return 'boolean';
  if (method !== 'getValue') return pattern.expectedType;

  const args = call.childForFieldName('arguments');
  const options = args?.namedChildren[1];
  if (options?.type === 'object') {
    const jsonTrue = options.namedChildren.some((pair) => {
      const key = pair.childForFieldName('key')?.text.replace(/['"]/g, '');
      return key === 'json' && pair.childForFieldName('value')?.text === 'true';
    });
    if (jsonTrue) return 'json';
  }

  const annotation = enclosingDeclarator(call)?.childForFieldName('type')?.text ?? '';
  const declared = annotation.replace(/^\s*:\s*/, '').trim();
  if (/^(string|String)$/.test(declared)) return 'string';
  if (/^(number|Number)$/.test(declared)) return 'number';
  if (/^(boolean|Boolean)$/.test(declared)) return 'boolean';
  if (/json|record|object/i.test(declared)) return 'json';
  return pattern.expectedType;
}

/** AST-only extractor for the documented Flagsmith JavaScript/TypeScript SDK calls. */
export function extractJsTsReferences(root: Node, context: ExtractorContext): FlagReference[] {
  const { receivers } = sdkBindings(root);
  if (receivers.size === 0 && context.wrappers.length === 0) return [];

  const table: ConstantTable = buildConstantTable(root, 'js');
  const wrappers = wrapperByName(context);
  const references: FlagReference[] = [];

  walk(root, (node) => {
    if (node.type !== 'call_expression') return;
    const functionNode = node.childForFieldName('function');
    if (!functionNode) return;

    let method: string | null = null;
    let receiver: Node | null = null;
    if (functionNode.type === 'member_expression') {
      method = functionNode.childForFieldName('property')?.text ?? null;
      receiver = functionNode.childForFieldName('object') ?? null;
    } else if (functionNode.type === 'identifier') {
      method = functionNode.text;
    }
    if (!method) return;

    const wrapper = wrappers.get(method);
    const pattern = JS_SDK_METHODS[method];
    if (!wrapper && !pattern) return;
    if (!wrapper && !(receiver?.type === 'identifier' && receivers.has(receiver.text))) {
      return;
    }

    const argumentIndex = wrapper?.argumentIndex ?? 0;
    const nameNode = node.childForFieldName('arguments')?.namedChildren[argumentIndex] ?? null;
    if (!nameNode) return;
    const resolved = resolveName(nameNode, table);
    const sdk = wrapper?.sdk ?? pattern?.sdk ?? 'registered-wrapper';
    const expectedType = inferExpectedType(
      node,
      method,
      pattern ?? { sdk, expectedType: wrapper?.expectedType ?? 'unknown' },
      wrappers,
    );

    references.push(
      buildReference(
        nameNode,
        node,
        context,
        method,
        sdk,
        expectedType,
        resolved?.value ?? null,
        resolved ? resolved.resolution : 'dynamic',
        jsEnclosingScope(node),
      ),
    );
  });

  return references.sort((a, b) => a.line - b.line || a.column - b.column);
}
