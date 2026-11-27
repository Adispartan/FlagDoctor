import type { ExpectedType, FlagReference } from '@flagdoctor/shared-types';
import type { Node } from 'web-tree-sitter';
import { buildConstantTable, resolveName, type ConstantTable } from '../constants.js';
import { JAVA_SDK_METHODS } from '../sdkPatterns.js';
import { buildReference, walk, wrapperByName, type ExtractorContext } from './context.js';

const FLAGS_FACTORIES = new Set(['getEnvironmentFlags', 'getIdentityFlags']);

interface JavaSdkImports {
  flagsType: string | null;
  clientType: string | null;
}

function invocationName(node: Node): string | null {
  return node.type === 'method_invocation' ? (node.childForFieldName('name')?.text ?? null) : null;
}

/** Only exact Flagsmith imports are accepted; similar classes are not SDK types. */
function importedSdkTypes(root: Node): JavaSdkImports {
  const result: JavaSdkImports = { flagsType: null, clientType: null };
  walk(root, (node) => {
    if (node.type !== 'import_declaration') return;
    let fqn = node.text.trim();
    if (fqn.startsWith('import ')) fqn = fqn.slice(7).trim();
    if (fqn.startsWith('static ')) fqn = fqn.slice(7).trim();
    if (fqn.endsWith(';')) fqn = fqn.slice(0, -1).trim();
    if (fqn === 'com.flagsmith.models.Flags') result.flagsType = 'Flags';
    if (fqn === 'com.flagsmith.FlagsmithClient') result.clientType = 'FlagsmithClient';
  });
  return result;
}

function clientVariables(root: Node, clientType: string | null): Set<string> {
  const names = new Set<string>();
  if (!clientType) return names;
  walk(root, (node) => {
    if (node.type === 'variable_declarator') {
      const name = node.childForFieldName('name');
      const type = node.parent?.childForFieldName('type')?.text.trim();
      if (name?.type === 'identifier' && type === clientType) names.add(name.text);
    }
    if (node.type === 'formal_parameter') {
      const name = node.childForFieldName('name');
      const type = node.childForFieldName('type')?.text.trim();
      if (name?.type === 'identifier' && type === clientType) names.add(name.text);
    }
  });
  return names;
}

/** Factory call is only trusted when invoked directly on a verified client variable. */
function verifiedFactory(node: Node | null, clientVariablesInScope: Set<string>): boolean {
  if (!node || node.type !== 'method_invocation') return false;
  const name = invocationName(node);
  if (!name || !FLAGS_FACTORIES.has(name)) return false;
  const receiver = node.childForFieldName('object');
  return receiver?.type === 'identifier' && clientVariablesInScope.has(receiver.text);
}

function flagsVariables(
  root: Node,
  imports: JavaSdkImports,
  clientVariablesInScope: Set<string>,
): Set<string> {
  const names = new Set<string>();
  walk(root, (node) => {
    if (node.type !== 'variable_declarator') return;
    const name = node.childForFieldName('name');
    if (name?.type !== 'identifier') return;
    const declaredType = node.parent?.childForFieldName('type')?.text.trim();
    if (
      declaredType === imports.flagsType ||
      verifiedFactory(node.childForFieldName('value'), clientVariablesInScope)
    ) {
      names.add(name.text);
    }
  });
  return names;
}

function isFlagsReceiver(
  receiver: Node | null,
  flagsVariablesInScope: Set<string>,
  clientVariablesInScope: Set<string>,
): boolean {
  if (receiver?.type === 'identifier') return flagsVariablesInScope.has(receiver.text);
  return verifiedFactory(receiver, clientVariablesInScope);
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

/** AST-only extractor for verified Flagsmith Java SDK calls on genuine Flags instances. */
export function extractJavaReferences(root: Node, context: ExtractorContext): FlagReference[] {
  const imports = importedSdkTypes(root);
  if ((!imports.flagsType || !imports.clientType) && context.wrappers.length === 0) return [];

  const clients = clientVariables(root, imports.clientType);
  const flags = flagsVariables(root, imports, clients);
  const table: ConstantTable = buildConstantTable(root, 'java');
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
    if (!wrapper && !isFlagsReceiver(receiver, flags, clients)) return;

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
