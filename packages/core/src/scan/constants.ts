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

export type ConstantLanguage = 'js' | 'java';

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

/** Innermost scope first, then each enclosing scope up to the program. */
export function scopeChain(node: Node): Node[] {
  const scopes: Node[] = [];
  let scope: Node | null = nearestScope(node);
  while (scope) {
    scopes.push(scope);
    if (scope.type === 'program') break;
    scope = outerScope(scope);
  }
  return scopes;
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

/** JavaScript/TypeScript: only `const` bindings are eligible; `let`/`var` are not. */
function isImmutableJsDeclarator(node: Node): boolean {
  const parent = node.parent;
  return (
    parent?.type === 'lexical_declaration' &&
    parent.children.some((child) => child.type === 'const')
  );
}

/** Java: only `final` field/local declarations are eligible. */
function isImmutableJavaDeclarator(node: Node): boolean {
  const parent = node.parent;
  if (
    !parent ||
    (parent.type !== 'field_declaration' && parent.type !== 'local_variable_declaration')
  ) {
    return false;
  }
  const modifiers = parent.namedChildren.find((child) => child.type === 'modifiers');
  return modifiers?.children.some((child) => child.type === 'final') ?? false;
}

/**
 * Same-file, scope-aware bindings. Every declaration is recorded, using null
 * for unknown/mutable/ambiguous bindings so that shadowing blocks an outer
 * constant rather than falling through to it.
 */
export function buildConstantTable(root: Node, language: ConstantLanguage): ConstantTable {
  const table: ConstantTable = new Map();

  const bind = (name: string, scope: Node, value: string | null): void => {
    const scoped = table.get(scope.id) ?? new Map<string, string | null>();
    scoped.set(name, previousValue(scoped, name, value));
    table.set(scope.id, scoped);
  };

  const visit = (node: Node): void => {
    if (node.type === 'variable_declarator') {
      const name = node.childForFieldName('name');
      if (name?.type === 'identifier') {
        const provablyImmutable =
          language === 'js' ? isImmutableJsDeclarator(node) : isImmutableJavaDeclarator(node);
        const value = provablyImmutable ? literalString(node.childForFieldName('value')) : null;
        bind(name.text, nearestScope(node), value);
      }
    }

    // Parameters shadow outer bindings but are never constants.
    if (language === 'js' && node.type === 'formal_parameters') {
      for (const child of node.namedChildren) {
        const pattern = child.type === 'identifier' ? child : child.childForFieldName('pattern');
        if (pattern?.type === 'identifier') bind(pattern.text, nearestScope(node), null);
      }
    }
    if (language === 'java' && node.type === 'formal_parameter') {
      const name = node.childForFieldName('name');
      if (name?.type === 'identifier') bind(name.text, nearestScope(node), null);
    }

    // Any assignment makes the binding uncertain in that scope.
    if (node.type === 'assignment_expression') {
      const left = node.childForFieldName('left') ?? node.namedChildren[0];
      if (left?.type === 'identifier') bind(left.text, nearestScope(node), null);
    }

    for (const child of node.namedChildren) visit(child);
  };

  visit(root);
  return table;
}

function previousValue(
  scoped: Map<string, string | null>,
  name: string,
  value: string | null,
): string | null {
  if (!scoped.has(name)) return value;
  const previous = scoped.get(name) ?? null;
  return previous === value ? value : null;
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

  for (const scope of scopeChain(node)) {
    const scoped = table.get(scope.id);
    if (scoped?.has(node.text)) {
      const found = scoped.get(node.text);
      return found === null || found === undefined
        ? null
        : { value: found, resolution: 'constant' };
    }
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
