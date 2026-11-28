import type { Finding } from '@flagdoctor/shared-types';
import { SeverityBadge } from '../app/ui.js';
import type { GalaxyLayout, GalaxyNode } from './galaxy.js';

interface NodeInspectorProps {
  readonly node: GalaxyNode | null;
  readonly layout: GalaxyLayout;
  readonly findings: readonly Finding[];
  readonly path: readonly GalaxyNode[];
  readonly shared: boolean;
  readonly expanded: boolean;
  readonly childCount: number;
  readonly onExpand: () => void;
  readonly onClear: () => void;
  readonly onFocusFlag: (flagKey: string) => void;
}

function Line({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="fr-inspector-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function NodeInspector({
  node,
  layout,
  findings,
  path,
  shared,
  expanded,
  childCount,
  onExpand,
  onClear,
  onFocusFlag,
}: NodeInspectorProps) {
  const edges = node
    ? layout.edges.filter((edge) => edge.source === node.id || edge.target === node.id)
    : [];
  const neighbours = new Map<string, { label: string; kind: string }>();
  for (const edge of edges) {
    const otherId = edge.source === node?.id ? edge.target : edge.source;
    const other = layout.nodes.find((item) => item.id === otherId);
    if (other)
      neighbours.set(other.id, { label: other.label, kind: `${other.kind} · ${edge.relation}` });
  }
  const aiFindings =
    node?.kind === 'flag'
      ? findings.filter((finding) => finding.origin === 'llm' && finding.flagName === node.label)
      : [];

  return (
    <aside className="fr-inspector" aria-label="Node inspector">
      <div className="fr-inspector-head">
        <div>
          <p>NODE INSPECTOR</p>
          <h2>{node ? node.label : 'Nothing selected'}</h2>
        </div>
        <button type="button" className="fr-clear" onClick={onClear} disabled={!node}>
          Clear
        </button>
      </div>

      {!node ? (
        <div className="fr-inspector-empty">
          <span aria-hidden="true">◎</span>
          <p>
            Choose a flag in the landscape to reveal its code neighborhood, then pick a check site
            to trace a path.
          </p>
        </div>
      ) : (
        <div className="fr-inspector-body">
          <div className="fr-inspector-badges">
            <span className={`fr-badge fr-badge-${node.kind}`}>{node.kind}</span>
            {node.status && (
              <span className={`fr-badge fr-status-${node.status}`}>{node.status}</span>
            )}
            {shared && <span className="fr-badge fr-badge-shared">shared file</span>}
            {node.resolution && <span className="fr-badge">{node.resolution}</span>}
          </div>

          {node.kind === 'flag' && (
            <div className="fr-inspector-metrics">
              <div>
                <strong>{node.references}</strong>
                <span>CHECK SITES</span>
              </div>
              <div>
                <strong>{node.files}</strong>
                <span>FILES</span>
              </div>
              <div>
                <strong>{edges.length}</strong>
                <span>LINKS</span>
              </div>
            </div>
          )}

          {childCount > 0 && (
            <button
              type="button"
              className="button button-ghost fr-expand-button"
              onClick={onExpand}
            >
              {expanded
                ? `Collapse ${childCount} connected node${childCount === 1 ? '' : 's'}`
                : `Expand ${childCount} connected node${childCount === 1 ? '' : 's'}`}
            </button>
          )}
          {node.kind === 'flag' && node.flagKey && (
            <button
              type="button"
              className="button button-ghost fr-expand-button"
              onClick={() => onFocusFlag(node.flagKey!)}
            >
              Focus this flag →
            </button>
          )}

          <details className="fr-detail" open>
            <summary>Essentials</summary>
            {node.kind === 'check' ? (
              <>
                <Line label="SDK" value={node.sdk ?? 'unknown'} />
                <Line label="METHOD" value={node.method ?? 'unknown'} />
                <Line label="EXPECTED TYPE" value={node.expectedType ?? 'unknown'} />
                <Line
                  label="LOCATION"
                  value={`${node.filePath ?? 'unknown'}${node.line ? `:${node.line}:${node.column ?? ''}` : ''}`}
                />
              </>
            ) : (
              <>
                {node.filePath && <Line label="FILE" value={node.filePath} />}
                {node.repository && <Line label="REPOSITORY" value={node.repository} />}
                <Line label="CONNECTED" value={`${neighbours.size} entities`} />
              </>
            )}
          </details>

          {path.length > 1 && (
            <details className="fr-detail" open>
              <summary>Dependency path</summary>
              <ol className="fr-path-list">
                {path.map((item, index) => (
                  <li key={`${item.id}-${index}`}>
                    <span>{item.kind}</span>
                    <strong>{item.label}</strong>
                  </li>
                ))}
              </ol>
            </details>
          )}

          <details className="fr-detail">
            <summary>Connected entities ({neighbours.size})</summary>
            <ul className="fr-connected-list">
              {Array.from(neighbours.values())
                .slice(0, 20)
                .map((item) => (
                  <li key={`${item.kind}-${item.label}`}>
                    <span>{item.kind}</span> {item.label}
                  </li>
                ))}
            </ul>
          </details>

          {node.kind === 'related' && (
            <details className="fr-detail" open>
              <summary>Inference notice</summary>
              <p className="fr-inference-note">
                This relationship is inferred from naming heuristics, not from a traced call. It is
                never treated as confirmed evidence.
              </p>
            </details>
          )}

          {aiFindings.length > 0 && (
            <details className="fr-detail">
              <summary>AI analysis ({aiFindings.length} · low confidence)</summary>
              <ul className="fr-ai-list">
                {aiFindings.map((finding) => (
                  <li key={finding.id}>
                    <SeverityBadge severity={finding.severity} />
                    <p>{finding.message}</p>
                    {finding.suggestion && <small>→ {finding.suggestion}</small>}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <details className="fr-detail">
            <summary>Raw evidence</summary>
            <pre className="fr-raw-node">
              {JSON.stringify(
                {
                  id: node.id,
                  kind: node.kind,
                  status: node.status,
                  filePath: node.filePath,
                  repository: node.repository,
                  sdk: node.sdk,
                  method: node.method,
                  resolution: node.resolution,
                  expectedType: node.expectedType,
                  line: node.line,
                  column: node.column,
                },
                null,
                2,
              )}
            </pre>
          </details>
        </div>
      )}
    </aside>
  );
}
