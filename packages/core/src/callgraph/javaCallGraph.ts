import type { Node } from 'web-tree-sitter';
import { JAVA_CLASS_TYPES, JAVA_FUNCTION_TYPES, walk } from '../scan/extractors/context.js';
import type { SymbolRef } from './types.js';

export interface JavaClassInfo {
  readonly className: string;
  readonly annotations: readonly string[];
  readonly fields: ReadonlyMap<string, string>;
  readonly methods: readonly string[];
}

export interface JavaCallSite {
  readonly caller: SymbolRef;
  readonly calleeName: string;
  /** Simple class name of the receiver, when statically determinable. */
  readonly receiverType: string | null;
  readonly sameClass: boolean;
}

export interface JavaFileSymbols {
  readonly classes: JavaClassInfo[];
  readonly callSites: JavaCallSite[];
}

function annotationNames(node: Node): string[] {
  const modifiers = node.namedChildren.find((child) => child.type === 'modifiers');
  if (!modifiers) return [];
  return modifiers.namedChildren
    .filter((child) => child.type === 'marker_annotation' || child.type === 'annotation')
    .map((annotation) => annotation.childForFieldName('name')?.text)
    .filter((name): name is string => typeof name === 'string');
}

/** The node whose direct children are fields/methods: class, interface or enum constant body. */
function memberContainer(classNode: Node): Node | null {
  const body = classNode.namedChildren.find(
    (child) =>
      child.type === 'class_body' || child.type === 'interface_body' || child.type === 'enum_body',
  );
  if (!body) return null;
  if (body.type === 'enum_body') {
    return body.namedChildren.find((child) => child.type === 'enum_body_declarations') ?? null;
  }
  return body;
}

function fieldDeclarations(classBody: Node): Map<string, string> {
  const fields = new Map<string, string>();
  for (const member of classBody.namedChildren) {
    if (member.type !== 'field_declaration') continue;
    const typeText = member.childForFieldName('type')?.text.trim() ?? '';
    for (const declarator of member.namedChildren) {
      if (declarator.type !== 'variable_declarator') continue;
      const name = declarator.childForFieldName('name');
      if (name?.type === 'identifier') fields.set(name.text, typeText);
    }
  }
  return fields;
}

/** Local parameter/variable declared types within one method, for receiver resolution. */
function localDeclarations(methodNode: Node): Map<string, string> {
  const locals = new Map<string, string>();
  walk(methodNode, (node) => {
    if (node.type === 'formal_parameter') {
      const name = node.childForFieldName('name');
      const typeText = node.childForFieldName('type')?.text.trim() ?? '';
      if (name?.type === 'identifier') locals.set(name.text, typeText);
    }
    if (node.type === 'variable_declarator' && node.parent?.type === 'local_variable_declaration') {
      const name = node.childForFieldName('name');
      const typeText = node.parent.childForFieldName('type')?.text.trim() ?? '';
      if (name?.type === 'identifier') locals.set(name.text, typeText);
    }
  });
  return locals;
}

/** Call expressions directly in this method, not inside a nested method/class. */
function directInvocations(bodyLike: Node): Node[] {
  const result: Node[] = [];
  const visit = (node: Node): void => {
    if (node.type === 'method_invocation') result.push(node);
    for (const child of node.namedChildren) {
      if (JAVA_FUNCTION_TYPES.has(child.type) || JAVA_CLASS_TYPES.has(child.type)) continue;
      visit(child);
    }
  };
  visit(bodyLike);
  return result;
}

function simpleTypeName(typeText: string): string | null {
  if (!typeText) return null;
  const withoutGenerics = typeText.replace(/<.*>$/, '').trim();
  const segments = withoutGenerics.split('.');
  return segments[segments.length - 1] || null;
}

/** Best-effort symbol/call extraction for one Java file, for cross-file call-graph building. */
export function extractJavaSymbols(root: Node, filePath: string): JavaFileSymbols {
  const classes: JavaClassInfo[] = [];
  const callSites: JavaCallSite[] = [];

  walk(root, (classNode) => {
    if (!JAVA_CLASS_TYPES.has(classNode.type)) return;
    const className = classNode.childForFieldName('name')?.text;
    if (!className) return;

    const classBody = memberContainer(classNode);
    const fields = classBody ? fieldDeclarations(classBody) : new Map<string, string>();
    const methods = classBody
      ? classBody.namedChildren
          .filter((member) => JAVA_FUNCTION_TYPES.has(member.type))
          .map((member) => member.childForFieldName('name')?.text ?? '(constructor)')
      : [];
    classes.push({ className, annotations: annotationNames(classNode), fields, methods });

    if (!classBody) return;
    for (const member of classBody.namedChildren) {
      if (!JAVA_FUNCTION_TYPES.has(member.type)) continue;
      const functionName = member.childForFieldName('name')?.text ?? '(constructor)';
      const caller: SymbolRef = { filePath, className, functionName };
      const locals = localDeclarations(member);

      for (const invocation of directInvocations(member)) {
        const calleeName = invocation.childForFieldName('name')?.text;
        if (!calleeName) continue;
        const receiver = invocation.childForFieldName('object') ?? null;

        if (receiver === null || receiver.type === 'this') {
          callSites.push({ caller, calleeName, receiverType: null, sameClass: true });
          continue;
        }
        if (receiver.type === 'identifier') {
          const declaredType = locals.get(receiver.text) ?? fields.get(receiver.text) ?? null;
          callSites.push({
            caller,
            calleeName,
            receiverType: simpleTypeName(declaredType ?? ''),
            sameClass: false,
          });
          continue;
        }
        // Chained/complex receiver expressions are not resolved; recorded as unresolved.
        callSites.push({ caller, calleeName, receiverType: null, sameClass: false });
      }
    }
  });

  return { classes, callSites };
}
