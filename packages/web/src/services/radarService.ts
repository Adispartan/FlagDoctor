import type { Finding } from '@flagdoctor/shared-types';
import type { StoredScan } from './scanService.js';

export type RadarNodeType = 'repository' | 'file' | 'flag' | 'environment';
export type RadarState = 'matched' | 'missing' | 'archived' | 'warning' | 'dynamic' | 'provisional';

export interface RadarNode {
  readonly id: string;
  readonly type: RadarNodeType;
  readonly label: string;
  readonly state: RadarState;
  readonly detail: string;
  readonly scanId: string;
  readonly findingId?: string;
}

export interface RadarEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly state: RadarState;
  readonly label: string;
}

export interface RadarGraph {
  readonly nodes: RadarNode[];
  readonly edges: RadarEdge[];
  readonly scanIds: string[];
}

function stateForFinding(finding: Finding, scanStatus: StoredScan['report']['status']): RadarState {
  if (scanStatus !== 'completed') return 'provisional';
  if (finding.ruleId === 'FD001') return 'missing';
  if (finding.ruleId === 'FD002') return 'archived';
  if (finding.ruleId === 'FD004') return 'warning';
  if (finding.ruleId === 'FD006') return 'dynamic';
  if (finding.ruleId === 'FDLLM') return 'warning';
  return 'matched';
}

/** Build a real relationship graph from imported scan findings. No synthetic nodes. */
export function buildRadarGraph(scans: readonly StoredScan[]): RadarGraph {
  const nodes: RadarNode[] = [];
  const edges: RadarEdge[] = [];
  const seen = new Set<string>();

  const addNode = (node: RadarNode): void => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  };

  for (const scan of scans) {
    const repository = scan.report.repository ?? 'Local scan (no repository metadata)';
    const repoId = `repo:${repository}`;
    const envId = `env:${scan.report.environment}`;
    addNode({
      id: repoId,
      type: 'repository',
      label: repository,
      state: scan.report.status === 'completed' ? 'matched' : 'provisional',
      detail: `Repository metadata from imported report; status ${scan.report.status}.`,
      scanId: scan.id,
    });
    addNode({
      id: envId,
      type: 'environment',
      label: scan.report.environment,
      state: scan.report.status === 'completed' ? 'matched' : 'provisional',
      detail: `Flagsmith environment from imported report (project ${scan.report.project?.name ?? 'n/a'}).`,
      scanId: scan.id,
    });

    for (const finding of scan.report.findings) {
      const state = stateForFinding(finding, scan.report.status);
      const fileId = `file:${finding.filePath ?? 'unknown-file'}`;
      const flagId = `flag:${finding.flagName ?? `dynamic-${finding.id}`}`;
      addNode({
        id: fileId,
        type: 'file',
        label: finding.filePath ?? 'Unknown file',
        state,
        detail: `Source location ${finding.filePath ?? 'unavailable'}:${finding.line ?? '?'}`,
        scanId: scan.id,
        findingId: finding.id,
      });
      addNode({
        id: flagId,
        type: 'flag',
        label: finding.flagName ?? 'Unresolved reference',
        state,
        detail: finding.message,
        scanId: scan.id,
        findingId: finding.id,
      });

      const base = `${scan.id}:${finding.id}`;
      edges.push(
        { id: `${base}:repo-file`, source: repoId, target: fileId, state, label: 'contains' },
        { id: `${base}:file-flag`, source: fileId, target: flagId, state, label: finding.ruleId },
        { id: `${base}:flag-env`, source: flagId, target: envId, state, label: 'compared with' },
      );
    }
  }

  return { nodes, edges, scanIds: scans.map((scan) => scan.id) };
}

export function filterGraph(
  graph: RadarGraph,
  filters: { query?: string; state?: RadarState | 'all'; type?: RadarNodeType | 'all' },
): RadarGraph {
  const query = filters.query?.trim().toLowerCase() ?? '';
  const matched = graph.nodes.filter((node) => {
    if (filters.state && filters.state !== 'all' && node.state !== filters.state) return false;
    if (filters.type && filters.type !== 'all' && node.type !== filters.type) return false;
    return (
      !query ||
      node.label.toLowerCase().includes(query) ||
      node.detail.toLowerCase().includes(query)
    );
  });
  const ids = new Set(matched.map((node) => node.id));
  return {
    nodes: matched,
    edges: graph.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target)),
    scanIds: graph.scanIds,
  };
}
