import type { FlagDependency, FlagDependencyStatus, ImpactNode } from '@flagdoctor/shared-types';

export type GalaxyNodeKind =
  'repository' | 'directory' | 'file' | 'class' | 'function' | 'check' | 'flag' | 'related';

export type GalaxyRelation =
  'belongs' | 'contains' | 'checks' | 'references' | 'calls' | 'flow' | 'inferred';
export type GalaxyLayoutMode = 'network' | 'radial' | 'hierarchical';

export interface GalaxyNode {
  readonly id: string;
  readonly kind: GalaxyNodeKind;
  readonly label: string;
  readonly sublabel: string;
  readonly status: FlagDependencyStatus | null;
  readonly flagKey: string | null;
  readonly filePath: string | null;
  readonly repository: string | null;
  readonly sdk: string | null;
  readonly method: string | null;
  readonly resolution: string | null;
  readonly expectedType: string | null;
  readonly line: number | null;
  readonly column: number | null;
  readonly references: number;
  readonly files: number;
  readonly x: number;
  readonly y: number;
}

export interface GalaxyEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly relation: GalaxyRelation;
  readonly inferred: boolean;
}

export interface GalaxyLayout {
  readonly nodes: GalaxyNode[];
  readonly edges: GalaxyEdge[];
  readonly width: number;
  readonly height: number;
}

type DraftNode = Omit<GalaxyNode, 'x' | 'y'>;

export const NODE_KINDS: readonly GalaxyNodeKind[] = [
  'repository',
  'directory',
  'file',
  'class',
  'function',
  'check',
  'flag',
  'related',
];

const KIND_RANK: Record<GalaxyNodeKind, number> = {
  repository: 0,
  directory: 1,
  file: 2,
  class: 3,
  function: 4,
  check: 5,
  flag: 6,
  related: 7,
};

const KIND_RADIUS: Record<GalaxyNodeKind, number> = {
  repository: 22,
  directory: 20,
  file: 18,
  class: 16,
  function: 15,
  check: 13,
  flag: 38,
  related: 16,
};

export function nodeRadius(kind: GalaxyNodeKind): number {
  return KIND_RADIUS[kind];
}

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) / 4294967295;
}

function basename(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

function parent(path: string): string {
  const parts = path.split('/');
  return parts.length > 1 ? parts.slice(0, -1).join('/') : '';
}

function symbolKey(filePath: string, className: string | null, functionName: string): string {
  return `${filePath}#${className ?? ''}#${functionName}`;
}

function symbolLabel(className: string | null, functionName: string): string {
  return className ? `${className}.${functionName}()` : `${functionName}()`;
}

function directoryOf(filePath: string): string | null {
  const parentPath = parent(filePath);
  return parentPath && parentPath !== '.' ? parentPath : null;
}

interface GalaxyDraft {
  readonly nodes: Map<string, DraftNode>;
  readonly edges: Map<string, GalaxyEdge>;
}

function addNode(
  draft: GalaxyDraft,
  node: Omit<DraftNode, 'references' | 'files' | 'line' | 'column'> & {
    references?: number;
    files?: number;
    line?: number | null;
    column?: number | null;
  },
): void {
  if (draft.nodes.has(node.id)) return;
  draft.nodes.set(node.id, {
    ...node,
    line: node.line ?? null,
    column: node.column ?? null,
    references: node.references ?? 0,
    files: node.files ?? 0,
  });
}

function addEdge(
  draft: GalaxyDraft,
  source: string,
  target: string,
  relation: GalaxyRelation,
  inferred = false,
): void {
  if (source === target) return;
  const id = `${source}|${target}|${relation}`;
  if (!draft.edges.has(id)) draft.edges.set(id, { id, source, target, relation, inferred });
}

function addImpact(draft: GalaxyDraft, node: ImpactNode, bySymbol: Map<string, string>): string {
  const id = `function:${symbolKey(node.filePath, node.className, node.functionName)}`;
  bySymbol.set(symbolKey(node.filePath, node.className, node.functionName), id);
  addNode(draft, {
    id,
    kind: 'function',
    label: symbolLabel(node.className, node.functionName),
    sublabel: basename(node.filePath),
    status: null,
    flagKey: null,
    filePath: node.filePath,
    repository: null,
    sdk: null,
    method: null,
    resolution: null,
    expectedType: null,
  });
  return id;
}

/** Builds the real network behind a scan's dependency report. No synthetic entities. */
export function buildGalaxy(dependencies: readonly FlagDependency[]): GalaxyDraft {
  const draft: GalaxyDraft = { nodes: new Map(), edges: new Map() };

  for (const dependency of dependencies) {
    const flagId = `flag:${dependency.flagKey}`;
    addNode(draft, {
      id: flagId,
      kind: 'flag',
      label: dependency.flagName ?? 'unresolved reference',
      sublabel: dependency.status,
      status: dependency.status,
      flagKey: dependency.flagKey,
      filePath: null,
      repository: null,
      sdk: null,
      method: null,
      resolution: null,
      expectedType: null,
      references: dependency.sites.length,
      files: dependency.files.length,
    });

    for (const site of dependency.sites) {
      const repository = site.repository;
      const repoId = repository ? `repository:${repository}` : null;
      if (repoId && repository) {
        addNode(draft, {
          id: repoId,
          kind: 'repository',
          label: repository,
          sublabel: 'repository',
          status: null,
          flagKey: null,
          filePath: null,
          repository,
          sdk: null,
          method: null,
          resolution: null,
          expectedType: null,
        });
      }

      const directory = directoryOf(site.filePath);
      const dirId = directory ? `directory:${directory}` : null;
      if (dirId && directory) {
        addNode(draft, {
          id: dirId,
          kind: 'directory',
          label: basename(directory),
          sublabel: directory,
          status: null,
          flagKey: null,
          filePath: directory,
          repository,
          sdk: null,
          method: null,
          resolution: null,
          expectedType: null,
        });
        if (repoId) addEdge(draft, repoId, dirId, 'contains');
      }

      const fileId = `file:${site.filePath}`;
      addNode(draft, {
        id: fileId,
        kind: 'file',
        label: basename(site.filePath),
        sublabel: directory ?? site.filePath,
        status: null,
        flagKey: null,
        filePath: site.filePath,
        repository,
        sdk: null,
        method: null,
        resolution: null,
        expectedType: null,
      });
      if (dirId) addEdge(draft, dirId, fileId, 'contains');

      let ownerId = fileId;
      if (site.enclosingClass) {
        const classId = `class:${site.filePath}#${site.enclosingClass}`;
        addNode(draft, {
          id: classId,
          kind: 'class',
          label: site.enclosingClass,
          sublabel: basename(site.filePath),
          status: null,
          flagKey: null,
          filePath: site.filePath,
          repository,
          sdk: null,
          method: null,
          resolution: null,
          expectedType: null,
        });
        addEdge(draft, fileId, classId, 'contains');
        ownerId = classId;
      }

      const functionId = `function:${symbolKey(
        site.filePath,
        site.enclosingClass,
        site.enclosingFunction ?? '(module scope)',
      )}`;
      addNode(draft, {
        id: functionId,
        kind: 'function',
        label: site.enclosingFunction
          ? symbolLabel(site.enclosingClass, site.enclosingFunction)
          : 'module scope',
        sublabel: basename(site.filePath),
        status: null,
        flagKey: null,
        filePath: site.filePath,
        repository,
        sdk: null,
        method: null,
        resolution: null,
        expectedType: null,
      });
      addEdge(draft, ownerId, functionId, 'contains');

      const checkId = `check:${dependency.flagKey}:${site.filePath}:${site.line}:${site.column}`;
      addNode(draft, {
        id: checkId,
        kind: 'check',
        label: site.method,
        sublabel: `${site.sdk} · ${site.resolution}`,
        status: null,
        flagKey: dependency.flagKey,
        filePath: site.filePath,
        repository,
        sdk: site.sdk,
        method: site.method,
        resolution: site.resolution,
        expectedType: site.expectedType,
        line: site.line,
        column: site.column,
      });
      addEdge(draft, functionId, checkId, 'checks');
      addEdge(draft, checkId, flagId, 'references');
      if (repoId) addEdge(draft, repoId, flagId, 'belongs');

      const bySymbol = new Map<string, string>([
        [
          symbolKey(site.filePath, site.enclosingClass, site.enclosingFunction ?? '(module scope)'),
          functionId,
        ],
      ]);

      for (const caller of site.callers) {
        const id = addImpact(draft, caller, bySymbol);
        const via = caller.via ? bySymbol.get(caller.via) : null;
        addEdge(draft, via ?? id, via ? id : functionId, 'calls');
      }
      for (const callee of site.callees) {
        const id = addImpact(draft, callee, bySymbol);
        const via = callee.via ? bySymbol.get(callee.via) : null;
        addEdge(draft, via ?? functionId, id, 'calls');
      }
      for (const flow of site.flow) {
        const id = addImpact(draft, flow, bySymbol);
        const via = flow.via ? bySymbol.get(flow.via) : null;
        addEdge(draft, via ?? functionId, id, 'flow');
      }
    }

    for (const related of dependency.relatedCode) {
      const id = `related:${related.filePath}#${related.className ?? ''}`;
      addNode(draft, {
        id,
        kind: 'related',
        label: related.className ?? basename(related.filePath),
        sublabel: `inferred: ${related.matchedTerms.join(', ') || 'name match'}`,
        status: null,
        flagKey: dependency.flagKey,
        filePath: related.filePath,
        repository: null,
        sdk: null,
        method: null,
        resolution: null,
        expectedType: null,
      });
      addEdge(draft, flagId, id, 'inferred', true);
    }
  }

  return draft;
}

/**
 * Rings are ellipses, wider than tall, because the canvas is. A circle forced "Fit" to shrink
 * the whole graph to the canvas height, which made every label tiny.
 */
export const RING_ASPECT_X = 1.45;
export const RING_ASPECT_Y = 0.85;

function initialPosition(node: DraftNode, index: number, count: number): { x: number; y: number } {
  const angle = (index / Math.max(1, count)) * Math.PI * 2 + hash(node.id) * 0.35;
  const radius =
    node.kind === 'flag'
      ? Math.max(170, count * 40)
      : node.kind === 'check'
        ? 260
        : node.kind === 'function'
          ? 360
          : node.kind === 'file'
            ? 470
            : node.kind === 'class'
              ? 540
              : node.kind === 'directory'
                ? 620
                : node.kind === 'repository'
                  ? 690
                  : 760;
  return {
    x: 800 + Math.cos(angle) * radius * RING_ASPECT_X,
    y: 480 + Math.sin(angle) * radius * RING_ASPECT_Y,
  };
}

/** Space a flag needs: its name and "refs · files" line sit below the node, so labels are wide. */
export const FLAG_LABEL_WIDTH = 250;
export const FLAG_LABEL_HEIGHT = 92;

/**
 * Pushes flags apart until no two labels overlap: their boxes must be separated either
 * horizontally or vertically. Deterministic (stable order, no randomness).
 */
export function separateFlagLabels(
  nodes: readonly DraftNode[],
  positions: Map<string, { x: number; y: number }>,
  passes = 120,
): void {
  const flags = nodes.filter((node) => node.kind === 'flag').map((node) => node.id);
  for (let pass = 0; pass < passes; pass += 1) {
    let moved = false;
    for (let first = 0; first < flags.length; first += 1) {
      for (let second = first + 1; second < flags.length; second += 1) {
        const a = positions.get(flags[first]!);
        const b = positions.get(flags[second]!);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = FLAG_LABEL_WIDTH - Math.abs(dx);
        const overlapY = FLAG_LABEL_HEIGHT - Math.abs(dy);
        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        // Resolve along the axis that needs the smaller move.
        if (overlapX <= overlapY) {
          const direction = dx === 0 ? (first % 2 === 0 ? 1 : -1) : Math.sign(dx);
          a.x -= (direction * overlapX) / 2;
          b.x += (direction * overlapX) / 2;
        } else {
          const direction = dy === 0 ? (first % 2 === 0 ? 1 : -1) : Math.sign(dy);
          a.y -= (direction * overlapY) / 2;
          b.y += (direction * overlapY) / 2;
        }
      }
    }
    if (!moved) return;
  }
}

function bucketOf(node: DraftNode): string {
  return node.flagKey ?? node.filePath ?? node.kind;
}

function relax(
  nodes: DraftNode[],
  edges: GalaxyEdge[],
  positions: Map<string, { x: number; y: number }>,
  iterations: number,
): void {
  const buckets = new Map<string, string[]>();
  for (const node of nodes) {
    const bucket = bucketOf(node);
    const list = buckets.get(bucket) ?? [];
    list.push(node.id);
    buckets.set(bucket, list);
  }

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const cooling = 1 - iteration / iterations;
    for (const edge of edges) {
      const source = positions.get(edge.source);
      const target = positions.get(edge.target);
      if (!source || !target) continue;
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const desired = edge.relation === 'inferred' ? 260 : edge.relation === 'contains' ? 110 : 150;
      const force = (distance - desired) * 0.01 * cooling;
      source.x += (dx / distance) * force;
      source.y += (dy / distance) * force;
      target.x -= (dx / distance) * force;
      target.y -= (dy / distance) * force;
    }

    for (const list of buckets.values()) {
      for (let first = 0; first < list.length; first += 1) {
        for (let second = first + 1; second < list.length; second += 1) {
          const a = positions.get(list[first]!);
          const b = positions.get(list[second]!);
          if (!a || !b) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.max(1, Math.hypot(dx, dy));
          const minimum = 74;
          if (distance >= minimum) continue;
          const force = (minimum - distance) * 0.04 * cooling;
          a.x -= (dx / distance) * force;
          a.y -= (dy / distance) * force;
          b.x += (dx / distance) * force;
          b.y += (dy / distance) * force;
        }
      }
    }

    for (const node of nodes) {
      const point = positions.get(node.id);
      if (!point) continue;
      point.x += (800 - point.x) * 0.0015;
      point.y += (480 - point.y) * 0.0015;
    }
  }
}

function finalize(
  drafts: Map<string, DraftNode>,
  edges: GalaxyEdge[],
  positions: Map<string, { x: number; y: number }>,
): GalaxyLayout {
  const xs = Array.from(positions.values(), (point) => point.x);
  const ys = Array.from(positions.values(), (point) => point.y);
  const minX = Math.min(0, ...xs);
  const minY = Math.min(0, ...ys);
  const offsetX = 80 - minX;
  const offsetY = 80 - minY;
  const nodes = Array.from(drafts.values()).map((draft) => {
    const point = positions.get(draft.id) ?? { x: 800, y: 480 };
    return { ...draft, x: Math.round(point.x + offsetX), y: Math.round(point.y + offsetY) };
  });
  return {
    nodes,
    edges,
    width: Math.max(900, Math.round(Math.max(...xs, 0) - minX + 160)),
    height: Math.max(520, Math.round(Math.max(...ys, 0) - minY + 160)),
  };
}

function networkLayout(drafts: Map<string, DraftNode>, edges: GalaxyEdge[]): GalaxyLayout {
  const nodes = Array.from(drafts.values()).sort((a, b) => a.id.localeCompare(b.id));
  const byKind = new Map<GalaxyNodeKind, DraftNode[]>();
  for (const node of nodes) {
    const list = byKind.get(node.kind) ?? [];
    list.push(node);
    byKind.set(node.kind, list);
  }
  const positions = new Map<string, { x: number; y: number }>();
  for (const [kind, list] of byKind) {
    list.forEach((node, index) => {
      positions.set(node.id, initialPosition(node, index, list.length));
      void kind;
    });
  }
  relax(nodes, edges, positions, 70);
  separateFlagLabels(nodes, positions);
  return finalize(drafts, edges, positions);
}

function hierarchicalLayout(drafts: Map<string, DraftNode>, edges: GalaxyEdge[]): GalaxyLayout {
  const nodes = Array.from(drafts.values()).sort(
    (a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.label.localeCompare(b.label),
  );
  const rows = new Map<GalaxyNodeKind, number>();
  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes) {
    const row = rows.get(node.kind) ?? 0;
    rows.set(node.kind, row + 1);
    positions.set(node.id, { x: 80 + KIND_RANK[node.kind] * 210, y: 70 + row * 74 });
  }
  return finalize(drafts, edges, positions);
}

function distancesFrom(edges: GalaxyEdge[], start: string): Map<string, number> {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
    adjacency.set(edge.target, [...(adjacency.get(edge.target) ?? []), edge.source]);
  }
  const distances = new Map<string, number>([[start, 0]]);
  let frontier = [start];
  let depth = 0;
  while (frontier.length > 0 && depth < 6) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const neighbour of adjacency.get(id) ?? []) {
        if (distances.has(neighbour)) continue;
        distances.set(neighbour, depth + 1);
        next.push(neighbour);
      }
    }
    frontier = next;
    depth += 1;
  }
  return distances;
}

function radialLayout(
  drafts: Map<string, DraftNode>,
  edges: GalaxyEdge[],
  focusId: string,
): GalaxyLayout {
  if (!drafts.has(focusId)) return networkLayout(drafts, edges);
  const distances = distancesFrom(edges, focusId);
  const groups = new Map<number, string[]>();
  for (const [id, distance] of distances) {
    const list = groups.get(distance) ?? [];
    list.push(id);
    groups.set(distance, list);
  }
  const positions = new Map<string, { x: number; y: number }>([[focusId, { x: 800, y: 480 }]]);
  for (const [distance, ids] of groups) {
    if (distance === 0) continue;
    ids.sort((a, b) => a.localeCompare(b));
    ids.forEach((id, index) => {
      const angle = (index / ids.length) * Math.PI * 2 + hash(id) * 0.2;
      const radius = distance * 165;
      positions.set(id, { x: 800 + Math.cos(angle) * radius, y: 480 + Math.sin(angle) * radius });
    });
  }
  const isolated = Array.from(drafts.keys()).filter((id) => !positions.has(id));
  isolated.forEach((id, index) => {
    const angle = (index / Math.max(1, isolated.length)) * Math.PI * 2;
    positions.set(id, { x: 800 + Math.cos(angle) * 900, y: 480 + Math.sin(angle) * 900 });
  });
  return finalize(drafts, edges, positions);
}

/** Deterministic layout of the same graph data in one of three topologies. */
export function layoutGalaxy(
  draft: GalaxyDraft,
  mode: GalaxyLayoutMode = 'network',
  focusId: string | null = null,
): GalaxyLayout {
  const edges = Array.from(draft.edges.values());
  if (mode === 'hierarchical') return hierarchicalLayout(draft.nodes, edges);
  if (mode === 'radial' && focusId) return radialLayout(draft.nodes, edges, focusId);
  return networkLayout(draft.nodes, edges);
}

export function applyNodeKinds(
  layout: GalaxyLayout,
  enabled: Readonly<Record<GalaxyNodeKind, boolean>>,
): GalaxyLayout {
  const nodes = layout.nodes.filter((node) => enabled[node.kind] !== false);
  const ids = new Set(nodes.map((node) => node.id));
  return {
    ...layout,
    nodes,
    edges: layout.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
  };
}

export function searchGalaxy(nodes: readonly GalaxyNode[], query: string): Set<string> {
  const needle = query.trim().toLowerCase();
  if (!needle) return new Set();
  const matches = new Set<string>();
  for (const node of nodes) {
    const haystack = [
      node.label,
      node.sublabel,
      node.filePath ?? '',
      node.repository ?? '',
      node.sdk ?? '',
      node.method ?? '',
      node.resolution ?? '',
    ]
      .join(' ')
      .toLowerCase();
    if (haystack.includes(needle)) matches.add(node.id);
  }
  return matches;
}

/** Flag ids one or two hops from matched nodes, so a search can focus a whole subgraph. */
export function adjacentFlagKeys(layout: GalaxyLayout, matched: ReadonlySet<string>): Set<string> {
  const ids = new Set(matched);
  for (const edge of layout.edges) {
    if (matched.has(edge.source)) ids.add(edge.target);
    if (matched.has(edge.target)) ids.add(edge.source);
  }
  const keys = new Set<string>();
  for (const node of layout.nodes) {
    if (ids.has(node.id) && node.flagKey) keys.add(node.flagKey);
  }
  return keys;
}

/** Status filter plus the old text search and new graph-node search. */
export function searchDependencies(
  dependencies: readonly FlagDependency[],
  query: string,
  status: FlagDependencyStatus | 'all',
): FlagDependency[] {
  const base =
    status === 'all' ? dependencies : dependencies.filter((item) => item.status === status);
  const needle = query.trim().toLowerCase();
  if (!needle) return [...base];

  const textMatches = base.filter((dependency) =>
    [dependency.flagName ?? '', ...dependency.files, ...dependency.classes, ...dependency.functions]
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
  const layout = layoutGalaxy(buildGalaxy(base));
  const matched = searchGalaxy(layout.nodes, needle);
  const keys = adjacentFlagKeys(layout, matched);
  const graphMatches = base.filter(
    (dependency) => keys.has(dependency.flagKey) || matched.has(`flag:${dependency.flagKey}`),
  );
  const byKey = new Map<string, FlagDependency>();
  for (const dependency of [...textMatches, ...graphMatches])
    byKey.set(dependency.flagKey, dependency);
  return Array.from(byKey.values());
}

export interface GalaxyStats {
  readonly flags: number;
  readonly references: number;
  readonly files: number;
  readonly matched: number;
  readonly missing: number;
  readonly archived: number;
  readonly dynamic: number;
  readonly unknown: number;
}

export function galaxyStats(dependencies: readonly FlagDependency[]): GalaxyStats {
  const files = new Set<string>();
  for (const dependency of dependencies) {
    for (const file of dependency.files) files.add(file);
    for (const site of dependency.sites) files.add(site.filePath);
  }
  return {
    flags: dependencies.length,
    references: dependencies.reduce((sum, item) => sum + item.sites.length, 0),
    files: files.size,
    matched: dependencies.filter((item) => item.status === 'matched').length,
    missing: dependencies.filter((item) => item.status === 'missing').length,
    archived: dependencies.filter((item) => item.status === 'archived').length,
    dynamic: dependencies.filter((item) => item.status === 'dynamic').length,
    unknown: dependencies.filter((item) => item.status === 'unknown').length,
  };
}

/** Curved path between two node centres, with a deterministic bend per edge. */
export function edgeCurve(
  source: { x: number; y: number },
  target: { x: number; y: number },
  id: string,
): { d: string; midX: number; midY: number } {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const bend = (hash(id) - 0.5) * Math.min(90, length * 0.28);
  const midX = (source.x + target.x) / 2 - (dy / length) * bend;
  const midY = (source.y + target.y) / 2 + (dx / length) * bend;
  return { d: `M${source.x} ${source.y} Q${midX} ${midY} ${target.x} ${target.y}`, midX, midY };
}

export function graphNeighbours(layout: GalaxyLayout, id: string, depth = 1): Set<string> {
  const seen = new Set<string>([id]);
  let frontier = [id];
  for (let step = 0; step < depth; step += 1) {
    const next: string[] = [];
    for (const edge of layout.edges) {
      if (frontier.includes(edge.source) && !seen.has(edge.target)) {
        seen.add(edge.target);
        next.push(edge.target);
      }
      if (frontier.includes(edge.target) && !seen.has(edge.source)) {
        seen.add(edge.source);
        next.push(edge.source);
      }
    }
    frontier = next;
  }
  return seen;
}

/* ------------------------- progressive exploration ------------------------ */

export type RelationGroup = 'direct' | 'calls' | 'inferred' | 'shared';

export interface RelationToggles {
  readonly direct: boolean;
  readonly calls: boolean;
  readonly inferred: boolean;
  readonly shared: boolean;
}

export type ExplorationLevel = 'landscape' | 'focus' | 'trace';

export interface GalaxyProjectionOptions {
  readonly level: ExplorationLevel;
  readonly flagKey: string | null;
  readonly checkId: string | null;
  readonly expanded: ReadonlySet<string>;
  readonly relations: RelationToggles;
}

export interface GalaxyProjection {
  readonly layout: GalaxyLayout;
  readonly hiddenCount: number;
  readonly path: GalaxyNode[];
}

export function relationGroup(edge: GalaxyEdge): RelationGroup {
  if (edge.relation === 'inferred') return 'inferred';
  if (edge.relation === 'calls' || edge.relation === 'flow') return 'calls';
  if (edge.relation === 'references' || edge.relation === 'checks') return 'direct';
  return 'shared';
}

export function isRelationVisible(edge: GalaxyEdge, relations: RelationToggles): boolean {
  return relations[relationGroup(edge)];
}

function draftFromLayout(
  layout: GalaxyLayout,
  nodes: readonly GalaxyNode[],
  edges: readonly GalaxyEdge[],
): GalaxyDraft {
  const nodeMap = new Map<string, DraftNode>();
  for (const item of nodes) {
    const { x, y, ...node } = item;
    void x;
    void y;
    nodeMap.set(node.id, node);
  }
  const edgeMap = new Map<string, GalaxyEdge>();
  for (const edge of edges) edgeMap.set(edge.id, edge);
  return { nodes: nodeMap, edges: edgeMap };
}

/** Shortest undirected path between two nodes, used for code-path tracing. */
export function tracePath(layout: GalaxyLayout, from: string, to: string): GalaxyNode[] {
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  if (!byId.has(from) || !byId.has(to)) return [];
  const previous = new Map<string, string | null>([[from, null]]);
  let frontier = [from];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      if (id === to) break;
      for (const edge of layout.edges) {
        const neighbour =
          edge.source === id ? edge.target : edge.target === id ? edge.source : null;
        if (!neighbour || previous.has(neighbour)) continue;
        previous.set(neighbour, id);
        next.push(neighbour);
      }
    }
    if (previous.has(to)) break;
    frontier = next;
  }
  if (!previous.has(to)) return [];
  const ids: string[] = [];
  let cursor: string | null | undefined = to;
  while (cursor) {
    ids.unshift(cursor);
    cursor = previous.get(cursor);
  }
  return ids.map((id) => byId.get(id)!).filter(Boolean);
}

/** Files referenced by more than one flag in the report, without duplicating nodes. */
export function sharedFileIds(layout: GalaxyLayout): Set<string> {
  const shared = new Set<string>();
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  for (const node of layout.nodes) {
    if (node.kind !== 'file' || !node.filePath) continue;
    const flags = new Set<string>();
    for (const edge of layout.edges) {
      if (!edge.source.startsWith('check:') || !edge.target.startsWith('flag:')) continue;
      const check = byId.get(edge.source);
      if (check?.filePath === node.filePath) flags.add(edge.target);
    }
    if (flags.size > 1) shared.add(node.id);
  }
  return shared;
}

/** Breadcrumb entities for a selected node, in hierarchy order. */
export function breadcrumbFor(layout: GalaxyLayout, node: GalaxyNode): GalaxyNode[] {
  const byId = new Map(layout.nodes.map((item) => [item.id, item]));
  if (node.kind === 'check') {
    const crumbs: GalaxyNode[] = [];
    const file = layout.nodes.find(
      (item) => item.kind === 'file' && item.filePath === node.filePath,
    );
    if (file) crumbs.push(file);
    const functionEdge = layout.edges.find(
      (edge) => edge.target === node.id && edge.relation === 'checks',
    );
    const functionNode = functionEdge ? byId.get(functionEdge.source) : undefined;
    if (functionNode) crumbs.push(functionNode);
    crumbs.push(node);
    const flagEdge = layout.edges.find(
      (edge) => edge.source === node.id && edge.relation === 'references',
    );
    const flagNode = flagEdge ? byId.get(flagEdge.target) : undefined;
    if (flagNode) crumbs.push(flagNode);
    return crumbs;
  }
  return [node];
}

/**
 * Progressive disclosure: reveal only entities relevant to the current level.
 * Nothing in the report is discarded; hidden counts are returned for the UI.
 */
export function projectGalaxy(
  layout: GalaxyLayout,
  options: GalaxyProjectionOptions,
): GalaxyProjection {
  const { level, flagKey, checkId, expanded, relations } = options;
  const visibleEdges = layout.edges.filter((edge) => isRelationVisible(edge, relations));
  const included = new Set<string>();
  const selectedEdges: GalaxyEdge[] = [];

  if (level === 'landscape') {
    for (const node of layout.nodes) {
      if (node.kind === 'flag' || (relations.shared && node.kind === 'repository')) {
        included.add(node.id);
      }
    }
    for (const edge of visibleEdges) {
      if (edge.relation === 'belongs' && included.has(edge.source) && included.has(edge.target)) {
        selectedEdges.push(edge);
      }
    }
    const nodes = layout.nodes.filter((node) => included.has(node.id));
    return {
      layout: layoutGalaxy(draftFromLayout(layout, nodes, selectedEdges)),
      hiddenCount: layout.nodes.length - included.size,
      path: [],
    };
  }

  const flagId = flagKey ? `flag:${flagKey}` : null;
  if (level === 'trace' && checkId && flagId) {
    const path = tracePath(layout, checkId, flagId);
    const pathIds = new Set(path.map((node) => node.id));
    for (const edge of layout.edges) {
      if (pathIds.has(edge.source) && pathIds.has(edge.target)) selectedEdges.push(edge);
    }
    return {
      layout: layoutGalaxy(draftFromLayout(layout, path, selectedEdges), 'radial', flagId),
      hiddenCount: layout.nodes.length - pathIds.size,
      path,
    };
  }

  if (!flagId) {
    return {
      layout: { nodes: [], edges: [], width: 900, height: 520 },
      hiddenCount: layout.nodes.length,
      path: [],
    };
  }

  included.add(flagId);
  const expandFrom = (id: string): void => {
    for (const edge of visibleEdges) {
      const neighbour = edge.source === id ? edge.target : edge.target === id ? edge.source : null;
      if (!neighbour) continue;
      if ((edge.relation === 'belongs' || edge.relation === 'contains') && !relations.shared) {
        continue;
      }
      // A shared repository must not pull unrelated flags into a focused view.
      if (id !== flagId && neighbour.startsWith('flag:') && neighbour !== flagId) continue;
      if (edge.relation === 'belongs' && neighbour.startsWith('flag:') && neighbour !== flagId) {
        continue;
      }
      included.add(neighbour);
    }
  };

  for (const edge of visibleEdges) {
    if (edge.source === flagId || edge.target === flagId) {
      included.add(edge.source);
      included.add(edge.target);
    }
  }
  if (relations.shared) {
    for (const id of Array.from(included)) expandFrom(id);
  }
  for (const id of expanded) {
    if (included.has(id)) expandFrom(id);
  }

  const nodes = layout.nodes.filter((node) => included.has(node.id));
  for (const edge of visibleEdges) {
    if (included.has(edge.source) && included.has(edge.target)) selectedEdges.push(edge);
  }
  return {
    layout: layoutGalaxy(draftFromLayout(layout, nodes, selectedEdges), 'radial', flagId),
    hiddenCount: layout.nodes.length - included.size,
    path: [],
  };
}

export function searchResultNodes(layout: GalaxyLayout, query: string, limit = 12): GalaxyNode[] {
  const ids = searchGalaxy(layout.nodes, query);
  if (ids.size === 0) return [];
  const priority: Record<GalaxyNodeKind, number> = {
    flag: 0,
    check: 1,
    function: 2,
    file: 3,
    class: 4,
    directory: 5,
    repository: 6,
    related: 7,
  };
  return layout.nodes
    .filter((node) => ids.has(node.id))
    .sort((a, b) => priority[a.kind] - priority[b.kind] || a.label.localeCompare(b.label))
    .slice(0, limit);
}
