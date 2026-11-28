import type { FlagDependency, ImpactNode, Layer } from '@flagdoctor/shared-types';

export type RadarNodeKind = 'caller' | 'function' | 'flag' | 'flow' | 'callee' | 'related';

export interface RadarNode {
  readonly id: string;
  readonly kind: RadarNodeKind;
  readonly label: string;
  readonly sublabel: string;
  readonly layer: Layer | null;
  /** Flag nodes only. */
  readonly status: FlagDependency['status'] | null;
  readonly filePath: string | null;
  readonly flagKey: string | null;
  readonly x: number;
  readonly y: number;
}

export interface RadarEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  /** Inferred edges come from naming, not from calls. */
  readonly inferred: boolean;
}

export interface RadarLayout {
  readonly nodes: RadarNode[];
  readonly edges: RadarEdge[];
  readonly width: number;
  readonly height: number;
}

export const COLUMN_WIDTH = 250;
export const ROW_HEIGHT = 58;
const MARGIN_X = 24;
const MARGIN_Y = 36;

type Draft = Omit<RadarNode, 'x' | 'y'> & { column: number };

function key(node: { filePath: string; className: string | null; functionName: string }): string {
  return `${node.filePath}#${node.className ?? ''}#${node.functionName}`;
}

function symbol(node: { className: string | null; functionName: string }): string {
  return node.className ? `${node.className}.${node.functionName}()` : `${node.functionName}()`;
}

/**
 * Builds the dependency picture for the FlagRadar graph.
 *
 * Columns run left to right: callers (furthest first) → the function that checks the
 * flag → the flag → what the check leads to (callees, then name-inferred related code).
 * With a focused flag the whole chain is drawn; without one only the nearest callers are,
 * so a project with many flags stays readable.
 */
export function buildDependencyRadar(
  dependencies: readonly FlagDependency[],
  options: { focus?: string | null; maxCallerDepth?: number } = {},
): RadarLayout {
  const focused = options.focus
    ? dependencies.filter((dependency) => dependency.flagKey === options.focus)
    : null;
  const shown = focused ?? dependencies;
  const detailed = focused !== null;
  const maxDepth = options.maxCallerDepth ?? (detailed ? 3 : 1);

  const drafts = new Map<string, Draft>();
  const edges = new Map<string, RadarEdge>();
  const addNode = (draft: Draft): void => {
    if (!drafts.has(draft.id)) drafts.set(draft.id, draft);
  };
  const addEdge = (source: string, target: string, inferred = false): void => {
    if (source === target) return;
    const id = `${source}->${target}`;
    if (!edges.has(id)) edges.set(id, { id, source, target, inferred });
  };

  // Callers occupy columns 0..maxDepth-1, the function and flag follow.
  const functionColumn = maxDepth;
  const flagColumn = maxDepth + 1;
  const calleeBase = flagColumn;

  const codeNode = (
    prefix: RadarNodeKind,
    node: ImpactNode,
    column: number,
  ): { id: string; sourceKey: string } => {
    const sourceKey = key(node);
    const id = `${prefix}:${sourceKey}`;
    addNode({
      id,
      kind: prefix,
      label: symbol(node),
      sublabel: node.filePath.split('/').slice(-2).join('/'),
      layer: node.layer,
      status: null,
      filePath: node.filePath,
      flagKey: null,
      column,
    });
    return { id, sourceKey };
  };

  for (const dependency of shown) {
    const flagId = `flag:${dependency.flagKey}`;
    addNode({
      id: flagId,
      kind: 'flag',
      label: dependency.flagName ?? 'unresolved reference',
      sublabel: dependency.status,
      layer: null,
      status: dependency.status,
      filePath: null,
      flagKey: dependency.flagKey,
      column: flagColumn,
    });

    for (const site of dependency.sites) {
      const siteKey = key({
        filePath: site.filePath,
        className: site.enclosingClass,
        functionName: site.enclosingFunction ?? '(module scope)',
      });
      const functionId = `function:${siteKey}`;
      addNode({
        id: functionId,
        kind: 'function',
        label: site.enclosingFunction
          ? symbol({ className: site.enclosingClass, functionName: site.enclosingFunction })
          : 'module scope',
        sublabel: site.filePath.split('/').slice(-2).join('/'),
        layer: null,
        status: null,
        filePath: site.filePath,
        flagKey: null,
        column: functionColumn,
      });
      addEdge(functionId, flagId);

      // key (file#class#function) -> graph node id, so `via` links resolve to drawn nodes.
      const idByKey = new Map<string, string>([[siteKey, functionId]]);

      const callers = site.callers.filter((node) => node.depth <= maxDepth);
      for (const caller of callers) {
        const column = Math.max(0, functionColumn - caller.depth);
        const drawn = codeNode('caller', caller, column);
        idByKey.set(drawn.sourceKey, drawn.id);
      }
      for (const caller of callers) {
        const from = idByKey.get(key(caller))!;
        // Older reports have no `via`: fall back to a node one step closer to the check.
        const closer = callers.find((node) => node.depth === caller.depth - 1);
        const target =
          (caller.via ? idByKey.get(caller.via) : undefined) ??
          (closer ? idByKey.get(key(closer)) : undefined) ??
          functionId;
        addEdge(from, target);
      }

      if (detailed) {
        const flowIds = new Map<string, string>();
        for (const flow of site.flow) {
          const drawn = codeNode('flow', flow, functionColumn);
          flowIds.set(drawn.sourceKey, drawn.id);
          idByKey.set(drawn.sourceKey, drawn.id);
        }
        for (const flow of site.flow) {
          const from = flowIds.get(key(flow))!;
          const parent = flow.via ? idByKey.get(flow.via) : undefined;
          // A flow node was reached from a direct caller; without `via`, hang it off the nearest one.
          const fallback = callers.find((node) => node.depth === 1);
          addEdge(
            parent ?? (fallback ? idByKey.get(key(fallback)) : undefined) ?? functionId,
            from,
          );
        }

        for (const callee of site.callees) {
          const drawn = codeNode('callee', callee, calleeBase + callee.depth);
          const parent = callee.via ? idByKey.get(callee.via) : undefined;
          idByKey.set(drawn.sourceKey, drawn.id);
          addEdge(parent ?? functionId, drawn.id);
        }
      }
    }

    if (detailed) {
      const relatedColumn =
        Math.max(
          flagColumn,
          ...Array.from(drafts.values())
            .filter((draft) => draft.kind === 'callee')
            .map((draft) => draft.column),
        ) + 1;
      for (const related of dependency.relatedCode) {
        const id = `related:${related.filePath}#${related.className ?? ''}`;
        addNode({
          id,
          kind: 'related',
          label: related.className ?? related.filePath.split('/').pop() ?? related.filePath,
          sublabel: `matched: ${related.matchedTerms.join(', ')}`,
          layer: related.layer,
          status: null,
          filePath: related.filePath,
          flagKey: null,
          column: relatedColumn,
        });
        addEdge(flagId, id, true);
      }
    }
  }

  // Stack each column top to bottom in insertion order; drop empty leading columns.
  const columns = Array.from(new Set(Array.from(drafts.values(), (draft) => draft.column))).sort(
    (a, b) => a - b,
  );
  const columnIndex = new Map(columns.map((column, index) => [column, index]));
  const rows = new Map<number, number>();
  const nodes: RadarNode[] = [];
  for (const draft of drafts.values()) {
    const { column, ...rest } = draft;
    const index = columnIndex.get(column)!;
    const row = rows.get(index) ?? 0;
    rows.set(index, row + 1);
    nodes.push({ ...rest, x: MARGIN_X + index * COLUMN_WIDTH, y: MARGIN_Y + row * ROW_HEIGHT });
  }

  const tallest = Math.max(0, ...rows.values());
  return {
    nodes,
    edges: Array.from(edges.values()),
    width: MARGIN_X * 2 + Math.max(1, columns.length) * COLUMN_WIDTH,
    height: MARGIN_Y * 2 + Math.max(1, tallest) * ROW_HEIGHT,
  };
}

/** Ids reachable in one hop from `id`, for hover highlighting. */
export function neighbours(layout: RadarLayout, id: string): Set<string> {
  const related = new Set<string>([id]);
  for (const edge of layout.edges) {
    if (edge.source === id) related.add(edge.target);
    if (edge.target === id) related.add(edge.source);
  }
  return related;
}
