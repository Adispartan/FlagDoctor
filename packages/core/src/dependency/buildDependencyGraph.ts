import type {
  DependencySite,
  FlagDependency,
  FlagDependencyStatus,
  FlagReference,
  FlagSnapshot,
  ImpactNode,
} from '@flagdoctor/shared-types';
import { findCallees, findCallers, type CallGraph } from '../callgraph/buildCallGraph.js';
import { symbolKey, type SymbolRef } from '../callgraph/types.js';
import { findRelatedCode } from './relatedCode.js';

export interface BuildDependencyGraphOptions {
  readonly references: readonly FlagReference[];
  /** The evaluated environment snapshot, or null when it could not be fetched. */
  readonly snapshot: FlagSnapshot | null;
  /** Best-effort static call graph, for caller/callee impact chains. Omit to skip them. */
  readonly callGraph?: CallGraph | null;
}

function statusFor(flagName: string | null, snapshot: FlagSnapshot | null): FlagDependencyStatus {
  if (flagName === null) return 'dynamic';
  if (!snapshot) return 'unknown';
  const feature = snapshot.features[flagName];
  if (!feature) return 'missing';
  return feature.archived ? 'archived' : 'matched';
}

function toSite(reference: FlagReference, callGraph: CallGraph | null | undefined): DependencySite {
  const ref =
    reference.enclosingFunction !== null
      ? {
          filePath: reference.filePath,
          className: reference.enclosingClass,
          functionName: reference.enclosingFunction,
        }
      : null;
  const callers = ref && callGraph ? findCallers(callGraph, ref) : [];
  return {
    repository: reference.repository,
    filePath: reference.filePath,
    enclosingClass: reference.enclosingClass,
    enclosingFunction: reference.enclosingFunction,
    line: reference.line,
    column: reference.column,
    sdk: reference.sdk,
    method: reference.method,
    expectedType: reference.expectedType,
    resolution: reference.resolution,
    callers,
    callees: ref && callGraph ? findCallees(callGraph, ref) : [],
    flow: ref && callGraph ? flowOf(callGraph, ref, callers) : [],
  };
}

const MAX_FLOW_NODES = 20;

/** Callees of each direct caller (two hops), excluding the flagged function itself. */
function flowOf(callGraph: CallGraph, ref: SymbolRef, callers: readonly ImpactNode[]): ImpactNode[] {
  const own = symbolKey(ref);
  const seen = new Set<string>([own]);
  const flow: ImpactNode[] = [];
  for (const caller of callers) {
    if (caller.depth !== 1) continue;
    seen.add(symbolKey(caller));
    for (const node of findCallees(callGraph, caller, 2)) {
      const key = symbolKey(node);
      if (seen.has(key)) continue;
      seen.add(key);
      flow.push(node);
      if (flow.length >= MAX_FLOW_NODES) return flow;
    }
  }
  return flow;
}

function unique(values: readonly (string | null)[]): string[] {
  return Array.from(new Set(values.filter((value): value is string => value !== null))).sort();
}

/** A stable grouping key: the flag name when known, else one key per call site. */
function dependencyKey(reference: FlagReference): string {
  if (reference.flagName !== null) return reference.flagName;
  return `dynamic:${reference.filePath}:${reference.line}:${reference.column}`;
}

/**
 * Builds, for every flag referenced in source, the complete set of files,
 * classes and functions it affects — independent of whether a finding was
 * raised for it. Unresolved/dynamic references each form their own entry.
 */
export function buildDependencyGraph(options: BuildDependencyGraphOptions): FlagDependency[] {
  const groups = new Map<string, FlagReference[]>();
  for (const reference of options.references) {
    const key = dependencyKey(reference);
    const existing = groups.get(key);
    if (existing) existing.push(reference);
    else groups.set(key, [reference]);
  }

  const dependencies: FlagDependency[] = [];
  for (const [flagKey, references] of groups) {
    const flagName = references[0]!.flagName;
    const sites = references
      .map((reference) => toSite(reference, options.callGraph))
      .sort((a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line);
    const files = unique(sites.map((site) => site.filePath));
    dependencies.push({
      flagKey,
      flagName,
      status: statusFor(flagName, options.snapshot),
      sites,
      files,
      classes: unique(sites.map((site) => site.enclosingClass)),
      functions: unique(sites.map((site) => site.enclosingFunction)),
      relatedCode: findRelatedCode(flagName, files, options.callGraph),
    });
  }

  return dependencies.sort(
    (a, b) => (a.flagName ?? '￿').localeCompare(b.flagName ?? '￿') ||
      a.flagKey.localeCompare(b.flagKey),
  );
}
