import { posix } from 'node:path';
import { languageForFile } from '../scan/prefilter.js';
import { parseSource } from '../scan/parser.js';
import type { SourceProvider } from '../source/SourceProvider.js';
import { classifyLayer } from './classifyLayer.js';
import { extractJavaSymbols } from './javaCallGraph.js';
import { extractJsTsSymbols, type JsImportBinding } from './jsTsCallGraph.js';
import { symbolKey, type CallGraphNode, type ImpactNode, type Layer, type SymbolRef } from './types.js';

export interface BuildCallGraphOptions {
  readonly provider: SourceProvider;
  readonly maxFiles?: number;
  readonly maxFileBytes?: number;
  readonly signal?: AbortSignal;
}

export interface CallGraph {
  readonly nodes: ReadonlyMap<string, CallGraphNode>;
  readonly callersOf: ReadonlyMap<string, ReadonlySet<string>>;
  readonly calleesOf: ReadonlyMap<string, ReadonlySet<string>>;
}

const JS_EXTENSION_CANDIDATES = ['', '.ts', '.tsx', '.js', '.jsx'];
const JS_INDEX_CANDIDATES = ['/index.ts', '/index.tsx', '/index.js', '/index.jsx'];

/** Resolves a relative JS/TS import specifier to a known scanned file, or null. */
function resolveJsImportPath(fromFilePath: string, specifier: string, known: Set<string>): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null;
  const base = posix.normalize(posix.join(posix.dirname(fromFilePath), specifier));
  for (const suffix of JS_EXTENSION_CANDIDATES) {
    const candidate = `${base}${suffix}`;
    if (known.has(candidate)) return candidate;
  }
  for (const suffix of JS_INDEX_CANDIDATES) {
    const candidate = `${base}${suffix}`;
    if (known.has(candidate)) return candidate;
  }
  return null;
}

function addEdge(map: Map<string, Set<string>>, from: string, to: string): void {
  const existing = map.get(from);
  if (existing) existing.add(to);
  else map.set(from, new Set([to]));
}

/**
 * Builds a best-effort, static call graph across every scanned Java/JS/TS
 * file — independent of the flag-reference prefilter, since the files that
 * call into a flag check (controllers, routers, call sites) often mention no
 * flag SDK keyword themselves. Cross-class/cross-file resolution is
 * heuristic: same-simple-name class matching for Java, and typed
 * fields/parameters plus relative-import resolution for JS/TS. Calls that
 * cannot be resolved this way are simply omitted, never guessed.
 */
export async function buildCallGraph(options: BuildCallGraphOptions): Promise<CallGraph> {
  const maxFiles = options.maxFiles ?? 2000;
  const maxFileBytes = options.maxFileBytes ?? 2_000_000;
  const files = await options.provider.listFiles();

  const nodes = new Map<string, CallGraphNode>();
  const methodsByClassName = new Map<string, SymbolRef[]>();
  const topLevelFunctionsByFile = new Map<string, Set<string>>();
  const importsByFile = new Map<string, JsImportBinding[]>();
  type RawCallSite = {
    caller: SymbolRef;
    calleeName: string;
    receiverType: string | null;
    sameClass: boolean;
    bareIdentifier: boolean;
  };
  const rawCallSites: RawCallSite[] = [];

  const registerNode = (ref: SymbolRef, layer: Layer): void => {
    const key = symbolKey(ref);
    if (!nodes.has(key)) nodes.set(key, { ...ref, layer });
    if (ref.className) {
      const list = methodsByClassName.get(ref.className) ?? [];
      list.push(ref);
      methodsByClassName.set(ref.className, list);
    }
  };

  let scanned = 0;
  for (const file of files) {
    if (options.signal?.aborted) break;
    if (scanned >= maxFiles || file.sizeBytes > maxFileBytes) continue;
    const language = languageForFile(file.relativePath);
    if (!language) continue;

    let content: string;
    try {
      content = await options.provider.readFile(file.relativePath);
    } catch {
      continue;
    }

    try {
      const tree = await parseSource(language, content);
      if (language === 'java') {
        const symbols = extractJavaSymbols(tree.rootNode, file.relativePath);
        for (const classInfo of symbols.classes) {
          const layer = classifyLayer(classInfo.className, classInfo.annotations, file.relativePath);
          for (const methodName of classInfo.methods) {
            registerNode({ filePath: file.relativePath, className: classInfo.className, functionName: methodName }, layer);
          }
        }
        for (const site of symbols.callSites) rawCallSites.push({ ...site, bareIdentifier: false });
      } else {
        const symbols = extractJsTsSymbols(tree.rootNode, file.relativePath);
        const layerByClass = new Map(
          symbols.classes.map((info) => [
            info.className,
            classifyLayer(info.className, info.decorators, file.relativePath),
          ]),
        );
        for (const ref of symbols.functions) {
          const layer = ref.className ? layerByClass.get(ref.className) ?? 'other' : 'other';
          registerNode(ref, layer);
        }
        topLevelFunctionsByFile.set(file.relativePath, new Set(symbols.topLevelFunctions));
        importsByFile.set(file.relativePath, symbols.imports);
        for (const site of symbols.callSites) rawCallSites.push(site);
      }
      scanned += 1;
    } catch {
      continue;
    }
  }

  const knownFiles = new Set(files.map((file) => file.relativePath));
  const callersOf = new Map<string, Set<string>>();
  const calleesOf = new Map<string, Set<string>>();

  for (const site of rawCallSites) {
    const callerKey = symbolKey(site.caller);
    let calleeKey: string | null = null;

    if (site.sameClass) {
      const candidate: SymbolRef = { ...site.caller, functionName: site.calleeName };
      if (nodes.has(symbolKey(candidate))) calleeKey = symbolKey(candidate);
    } else if (site.receiverType !== null) {
      const matches = (methodsByClassName.get(site.receiverType) ?? []).filter(
        (ref) => ref.functionName === site.calleeName,
      );
      if (matches.length === 1) calleeKey = symbolKey(matches[0]!);
    } else if (site.bareIdentifier) {
      const sameFile = topLevelFunctionsByFile.get(site.caller.filePath);
      if (sameFile?.has(site.calleeName)) {
        calleeKey = symbolKey({
          filePath: site.caller.filePath,
          className: null,
          functionName: site.calleeName,
        });
      } else {
        const binding = (importsByFile.get(site.caller.filePath) ?? []).find(
          (candidate) => candidate.localName === site.calleeName && candidate.importedName !== 'default',
        );
        const resolvedFile = binding
          ? resolveJsImportPath(site.caller.filePath, binding.source, knownFiles)
          : null;
        if (resolvedFile && binding) {
          const target: SymbolRef = {
            filePath: resolvedFile,
            className: null,
            functionName: binding.importedName,
          };
          if (nodes.has(symbolKey(target))) calleeKey = symbolKey(target);
        }
      }
    }

    if (calleeKey) {
      addEdge(calleesOf, callerKey, calleeKey);
      addEdge(callersOf, calleeKey, callerKey);
    }
  }

  return { nodes, callersOf, calleesOf };
}

function bfs(
  graph: CallGraph,
  startRef: SymbolRef,
  adjacency: ReadonlyMap<string, ReadonlySet<string>>,
  maxDepth: number,
  maxNodes: number,
): ImpactNode[] {
  const startKey = symbolKey(startRef);
  const visited = new Set<string>([startKey]);
  const result: ImpactNode[] = [];
  let frontier = [startKey];
  let depth = 0;

  while (frontier.length > 0 && depth < maxDepth && result.length < maxNodes) {
    const next: string[] = [];
    for (const key of frontier) {
      for (const neighborKey of adjacency.get(key) ?? []) {
        if (visited.has(neighborKey)) continue;
        visited.add(neighborKey);
        const node = graph.nodes.get(neighborKey);
        if (node) {
          result.push({ ...node, depth: depth + 1, via: key });
          if (result.length >= maxNodes) break;
        }
        next.push(neighborKey);
      }
      if (result.length >= maxNodes) break;
    }
    frontier = next;
    depth += 1;
  }
  return result;
}

export const DEFAULT_IMPACT_DEPTH = 3;
export const DEFAULT_IMPACT_MAX_NODES = 20;

/** Functions that (transitively) call into `ref`, nearest first. */
export function findCallers(
  graph: CallGraph,
  ref: SymbolRef,
  maxDepth = DEFAULT_IMPACT_DEPTH,
  maxNodes = DEFAULT_IMPACT_MAX_NODES,
): ImpactNode[] {
  return bfs(graph, ref, graph.callersOf, maxDepth, maxNodes);
}

/** Functions that `ref` (transitively) calls, nearest first. */
export function findCallees(
  graph: CallGraph,
  ref: SymbolRef,
  maxDepth = DEFAULT_IMPACT_DEPTH,
  maxNodes = DEFAULT_IMPACT_MAX_NODES,
): ImpactNode[] {
  return bfs(graph, ref, graph.calleesOf, maxDepth, maxNodes);
}
