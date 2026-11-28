import type { Node } from 'web-tree-sitter';
import { literalString } from '../scan/constants.js';
import {
  JS_CLASS_TYPES,
  JS_FUNCTION_TYPES,
  jsClassName,
  jsFunctionName,
  nearestAncestor,
  walk,
} from '../scan/extractors/context.js';
import type { SymbolRef } from './types.js';

export interface JsClassInfo {
  readonly className: string;
  readonly decorators: readonly string[];
  readonly fields: ReadonlyMap<string, string>;
}

export interface JsImportBinding {
  readonly localName: string;
  readonly importedName: string;
  readonly source: string;
}

export interface JsCallSite {
  readonly caller: SymbolRef;
  readonly calleeName: string;
  readonly receiverType: string | null;
  readonly sameClass: boolean;
  readonly bareIdentifier: boolean;
}

export interface JsFileSymbols {
  readonly classes: JsClassInfo[];
  readonly functions: SymbolRef[];
  readonly topLevelFunctions: string[];
  readonly imports: JsImportBinding[];
  readonly callSites: JsCallSite[];
}

function typeAnnotationName(node: Node | null | undefined): string | null {
  if (!node) return null;
  const annotation = node.type === 'type_annotation' ? node : node.childForFieldName('type');
  const inner = annotation?.namedChildren[0];
  return inner?.text.replace(/<.*>$/, '').trim() ?? null;
}

function decoratorsOf(classNode: Node): string[] {
  const host = classNode.parent;
  if (!host) return [];
  const siblings = host.namedChildren;
  const index = siblings.findIndex((sibling) => sibling.id === classNode.id);
  if (index === -1) return [];

  const decorators: string[] = [];
  for (let i = index - 1; i >= 0; i -= 1) {
    const sibling = siblings[i]!;
    if (sibling.type !== 'decorator') break;
    const inner = sibling.namedChildren[0];
    const name =
      inner?.type === 'call_expression' ? inner.childForFieldName('function')?.text : inner?.text;
    if (name) decorators.unshift(name);
  }
  return decorators;
}

function classFields(classNode: Node): Map<string, string> {
  const fields = new Map<string, string>();
  const body = classNode.namedChildren.find((child) => child.type === 'class_body');
  if (!body) return fields;

  for (const member of body.namedChildren) {
    if (member.type === 'public_field_definition' || member.type === 'field_definition') {
      const name = member.childForFieldName('name')?.text;
      const type = typeAnnotationName(member);
      if (name && type) fields.set(name, type);
    }
    if (member.type === 'method_definition' && member.childForFieldName('name')?.text === 'constructor') {
      const parameters = member.childForFieldName('parameters');
      for (const parameter of parameters?.namedChildren ?? []) {
        const isProperty = parameter.namedChildren.some(
          (child) => child.type === 'accessibility_modifier',
        );
        if (!isProperty) continue;
        const name = parameter.childForFieldName('pattern')?.text;
        const type = typeAnnotationName(parameter);
        if (name && type) fields.set(name, type);
      }
    }
  }
  return fields;
}

function parameterTypes(functionNode: Node): Map<string, string> {
  const types = new Map<string, string>();
  const parameters = functionNode.childForFieldName('parameters');
  for (const parameter of parameters?.namedChildren ?? []) {
    if (parameter.type !== 'required_parameter' && parameter.type !== 'optional_parameter') continue;
    const name = parameter.childForFieldName('pattern')?.text;
    const type = typeAnnotationName(parameter);
    if (name && type) types.set(name, type);
  }
  return types;
}

/** Call expressions directly in this function, not inside a nested function/class. */
function directCalls(functionNode: Node): Node[] {
  const body = functionNode.childForFieldName('body') ?? functionNode;
  const result: Node[] = [];
  const visit = (node: Node): void => {
    if (node.type === 'call_expression') result.push(node);
    for (const child of node.namedChildren) {
      if (JS_FUNCTION_TYPES.has(child.type) || JS_CLASS_TYPES.has(child.type)) continue;
      visit(child);
    }
  };
  visit(body);
  return result;
}

function importBindings(root: Node): JsImportBinding[] {
  const bindings: JsImportBinding[] = [];
  walk(root, (node) => {
    if (node.type !== 'import_statement') return;
    const source = literalString(node.childForFieldName('source') ?? null);
    const clause = node.namedChildren.find((child) => child.type === 'import_clause');
    if (!source || !clause) return;

    for (const part of clause.namedChildren) {
      if (part.type === 'identifier') {
        bindings.push({ localName: part.text, importedName: 'default', source });
      }
      if (part.type === 'named_imports') {
        for (const specifier of part.namedChildren) {
          if (specifier.type !== 'import_specifier') continue;
          const name = specifier.childForFieldName('name')?.text ?? specifier.namedChildren[0]?.text;
          const alias = specifier.childForFieldName('alias')?.text;
          if (name) bindings.push({ localName: alias ?? name, importedName: name, source });
        }
      }
    }
  });
  return bindings;
}

/** Best-effort symbol/call extraction for one JS/TS file, for cross-file call-graph building. */
export function extractJsTsSymbols(root: Node, filePath: string): JsFileSymbols {
  const classes: JsClassInfo[] = [];
  const classFieldsByName = new Map<string, Map<string, string>>();
  walk(root, (node) => {
    if (!JS_CLASS_TYPES.has(node.type)) return;
    const className = jsClassName(node);
    if (!className) return;
    const fields = classFields(node);
    classFieldsByName.set(className, fields);
    classes.push({ className, decorators: decoratorsOf(node), fields });
  });

  const topLevelFunctions = new Set<string>();
  const functions: SymbolRef[] = [];
  const callSites: JsCallSite[] = [];

  walk(root, (node) => {
    if (!JS_FUNCTION_TYPES.has(node.type)) return;
    const classNode = nearestAncestor(node, JS_CLASS_TYPES);
    const className = classNode ? jsClassName(classNode) : null;
    const functionName = jsFunctionName(node);
    if (!functionName) return;
    if (className === null) topLevelFunctions.add(functionName);

    const caller: SymbolRef = { filePath, className, functionName };
    functions.push(caller);
    const fields = className ? classFieldsByName.get(className) ?? new Map() : new Map();
    const params = parameterTypes(node);

    for (const call of directCalls(node)) {
      const fn = call.childForFieldName('function');
      if (!fn) continue;

      if (fn.type === 'identifier') {
        callSites.push({
          caller,
          calleeName: fn.text,
          receiverType: null,
          sameClass: false,
          bareIdentifier: true,
        });
        continue;
      }

      if (fn.type !== 'member_expression') continue;
      const calleeName = fn.childForFieldName('property')?.text;
      if (!calleeName) continue;
      const object = fn.childForFieldName('object');

      if (object?.type === 'this') {
        callSites.push({ caller, calleeName, receiverType: null, sameClass: true, bareIdentifier: false });
        continue;
      }
      if (
        object?.type === 'member_expression' &&
        object.childForFieldName('object')?.type === 'this'
      ) {
        const fieldName = object.childForFieldName('property')?.text;
        const receiverType = fieldName ? fields.get(fieldName) ?? null : null;
        callSites.push({ caller, calleeName, receiverType, sameClass: false, bareIdentifier: false });
        continue;
      }
      if (object?.type === 'identifier') {
        const receiverType = params.get(object.text) ?? fields.get(object.text) ?? null;
        callSites.push({ caller, calleeName, receiverType, sameClass: false, bareIdentifier: false });
        continue;
      }
      callSites.push({ caller, calleeName, receiverType: null, sameClass: false, bareIdentifier: false });
    }
  });

  return {
    classes,
    functions,
    topLevelFunctions: Array.from(topLevelFunctions),
    imports: importBindings(root),
    callSites,
  };
}
