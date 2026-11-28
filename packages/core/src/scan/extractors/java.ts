import type { ExpectedType, FlagReference } from '@flagdoctor/shared-types';
import type { Node } from 'web-tree-sitter';
import { buildConstantTable, resolveName, scopeChain, type ConstantTable } from '../constants.js';
import { JAVA_SDK_METHODS } from '../sdkPatterns.js';
import {
  buildReference,
  javaEnclosingScope,
  walk,
  wrapperByName,
  type ExtractorContext,
} from './context.js';

const FLAGS_FACTORIES = new Set(['getEnvironmentFlags', 'getIdentityFlags']);

interface JavaSdkImports {
  flagsType: string | null;
  clientType: string | null;
}

interface JavaSymbol {
  readonly name: string;
  readonly typeText: string;
  readonly value: Node | null;
  readonly kind: 'parameter' | 'local' | 'field';
}

type JavaSymbolTable = Map<number, Map<string, JavaSymbol>>;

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

/** Parameters, locals and fields, keyed by lexical scope. */
function buildSymbolTable(root: Node): JavaSymbolTable {
  const table: JavaSymbolTable = new Map();
  const bind = (symbol: JavaSymbol, scope: Node): void => {
    const scoped = table.get(scope.id) ?? new Map<string, JavaSymbol>();
    const existing = scoped.get(symbol.name);
    scoped.set(
      symbol.name,
      existing && existing.typeText !== symbol.typeText ? { ...symbol, typeText: '' } : symbol,
    );
    table.set(scope.id, scoped);
  };

  walk(root, (node) => {
    if (node.type === 'variable_declarator') {
      const name = node.childForFieldName('name');
      const parent = node.parent;
      if (name?.type !== 'identifier' || !parent) return;
      if (parent.type !== 'field_declaration' && parent.type !== 'local_variable_declaration') {
        return;
      }
      bind(
        {
          name: name.text,
          typeText: parent.childForFieldName('type')?.text.trim() ?? '',
          value: node.childForFieldName('value'),
          kind: parent.type === 'field_declaration' ? 'field' : 'local',
        },
        scopeChain(node)[0] ?? node,
      );
    }

    if (node.type === 'formal_parameter') {
      const name = node.childForFieldName('name');
      if (name?.type !== 'identifier') return;
      bind(
        {
          name: name.text,
          typeText: node.childForFieldName('type')?.text.trim() ?? '',
          value: null,
          kind: 'parameter',
        },
        scopeChain(node)[0] ?? node,
      );
    }
  });

  return table;
}

function resolveSymbol(nameNode: Node, table: JavaSymbolTable): JavaSymbol | null {
  if (nameNode.type !== 'identifier') return null;
  for (const scope of scopeChain(nameNode)) {
    const symbol = table.get(scope.id)?.get(nameNode.text);
    if (symbol) return symbol;
  }
  return null;
}

function isClientSymbol(symbol: JavaSymbol, imports: JavaSdkImports): boolean {
  return imports.clientType !== null && symbol.typeText === imports.clientType;
}

function isFlagsSymbol(symbol: JavaSymbol, imports: JavaSdkImports): boolean {
  return imports.flagsType !== null && symbol.typeText === imports.flagsType;
}

/** Factory call is trusted only on a correctly scoped, verified client symbol. */
function verifiedFactory(
  node: Node | null,
  symbols: JavaSymbolTable,
  imports: JavaSdkImports,
): boolean {
  if (!node || node.type !== 'method_invocation') return false;
  const name = invocationName(node);
  if (!name || !FLAGS_FACTORIES.has(name)) return false;
  const receiver = node.childForFieldName('object');
  if (receiver?.type !== 'identifier') return false;
  const symbol = resolveSymbol(receiver, symbols);
  return symbol !== null && isClientSymbol(symbol, imports);
}

function isFlagsReceiver(
  receiver: Node | null,
  symbols: JavaSymbolTable,
  imports: JavaSdkImports,
): boolean {
  if (receiver?.type === 'identifier') {
    const symbol = resolveSymbol(receiver, symbols);
    if (!symbol) return false;
    return isFlagsSymbol(symbol, imports) || verifiedFactory(symbol.value, symbols, imports);
  }
  return verifiedFactory(receiver, symbols, imports);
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
  if (!imports.flagsType && !imports.clientType && context.wrappers.length === 0) return [];

  const symbols = buildSymbolTable(root);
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
    if (!wrapper && !isFlagsReceiver(receiver, symbols, imports)) return;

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
        javaEnclosingScope(node),
      ),
    );
  });

  return references.sort((a, b) => a.line - b.line || a.column - b.column);
}
