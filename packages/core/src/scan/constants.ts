import type { Node } from 'web-tree-sitter';

const SCOPE_TYPES = new Set([
  'program',
  'function_declaration',
  'function_expression',
  'arrow_function',
  'method_declaration',
  'constructor_declaration',
  'class_body',
  'block',
]);

/** Keyed by Tree-sitter node id: Node wrapper objects are not stable identities. */
export type ConstantTable = Map<number, Map<string, string | null>>;

function nearestScope(node: Node): Node {
  let current: Node | null = node.parent;
  while (current && !SCOPE_TYPES.has(current.type)) current = current.parent;
  return current ?? node;
}

function outerScope(node: Node): Node | null {
  let current: Node | null = node.parent;
  while (current) {
    if (SCOPE_TYPES.has(current.type)) return current;
    current = current.parent;
  }
  return null;
}

/** Only plain quoted strings without escapes are treated as statically known. */
export function literalString(input: Node | null): string | null {
  if (!input) return null;
  const node =
    input.type === 'as_expression' || input.type === 'parenthesized_expression'
      ? (input.namedChildren[0] ?? null)
      : input;
  if (!node || (node.type !== 'string' && node.type !== 'string_literal')) return null;
  const raw = node.text;
  if (raw.length < 2) return null;
  const quote = raw[0];
  if ((quote !== '"' && quote !== "'") || raw[raw.length - 1] !== quote) return null;
  const inner = raw.slice(1, -1);
  return inner.includes('\\') ? null : inner;
}

/** Same-file, scope-aware constants. Conflicting values become ambiguous (null). */
export function buildConstantTable(root: Node): ConstantTable {
  const table: ConstantTable = new Map();

  const visit = (node: Node): void => {
    if (node.type === 'variable_declarator') {
      const name = node.childForFieldName('name');
      const value = literalString(node.childForFieldName('value'));
      if (name?.type === 'identifier' && value !== null) {
        const scope = nearestScope(node);
        const scoped = table.get(scope.id) ?? new Map<string, string | null>();
        const previous = scoped.get(name.text);
        scoped.set(name.text, previous === undefined || previous === value ? value : null);
        table.set(scope.id, scoped);
      }
    }
    for (const child of node.namedChildren) visit(child);
  };

  visit(root);
  return table;
}

export interface ResolvedName {
  value: string;
  resolution: 'literal' | 'constant';
}

export function resolveName(node: Node, table: ConstantTable): ResolvedName | null {
  const literal = literalString(node);
  if (literal !== null && node.type !== 'identifier') {
    return { value: literal, resolution: 'literal' };
  }
  if (node.type !== 'identifier') return null;

  let scope: Node | null = nearestScope(node);
  while (scope) {
    const found = table.get(scope.id)?.get(node.text);
    if (found !== undefined) {
      return found === null ? null : { value: found, resolution: 'constant' };
    }
    if (scope.type === 'program') break;
    scope = outerScope(scope);
  }
  return null;
}

export function positionOf(node: Node): { line: number; column: number } {
  return { line: node.startPosition.row + 1, column: node.startPosition.column + 1 };
}

/** Bounded, redacted snippet; never used as evidence without an AST match. */
export function makeSnippet(text: string, maxLength = 160): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  const redacted = collapsed.replace(/\b[A-Za-z0-9_-]{40,}\b/g, '[REDACTED]');
  return redacted.length <= maxLength ? redacted : `${redacted.slice(0, maxLength - 1)}…`;
}
