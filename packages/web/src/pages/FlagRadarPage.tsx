import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Finding, FlagDependency } from '@flagdoctor/shared-types';
import { AiAnalysisPanel } from '../components/app/AiAnalysisPanel.js';
import { DependencyCard, STATUS_LABEL } from '../components/app/DependencyCards.js';
import {
  CodeBlock,
  CopyButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SeverityBadge,
} from '../components/app/ui.js';
import { useScans } from '../hooks/useScans.js';
import { filterDependencies } from '../services/dependencyService.js';
import {
  buildDependencyRadar,
  neighbours,
  type RadarEdge,
  type RadarNode,
} from '../services/dependencyRadar.js';

const NODE_WIDTH = 200;
const NODE_HEIGHT = 40;

const KIND_LABEL: Record<RadarNode['kind'], string> = {
  caller: 'Caller',
  function: 'Function that checks the flag',
  flag: 'Flag',
  flow: 'Used in the gated flow',
  callee: 'Called by the check',
  related: 'Related code (inferred from the name)',
};

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function edgePath(edge: RadarEdge, nodes: Map<string, RadarNode>): string | null {
  const from = nodes.get(edge.source);
  const to = nodes.get(edge.target);
  if (!from || !to) return null;
  if (to.x > from.x) {
    const x1 = from.x + NODE_WIDTH;
    const y1 = from.y + NODE_HEIGHT / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_HEIGHT / 2;
    const bend = (x2 - x1) / 2;
    return `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
  }
  // Same column (flow nodes reached through each other): connect bottom to top.
  const x = from.x + NODE_WIDTH / 2;
  const y1 = from.y + NODE_HEIGHT;
  const y2 = to.y;
  return `M${x} ${y1} C${x} ${y1 + 20} ${to.x + NODE_WIDTH / 2} ${y2 - 20} ${to.x + NODE_WIDTH / 2} ${y2}`;
}

function nodeClass(node: RadarNode, dimmed: boolean, selected: boolean): string {
  const tone =
    node.kind === 'flag' ? `rg-status-${node.status}` : `rg-layer-${node.layer ?? 'other'}`;
  return `rg-node rg-${node.kind} ${tone} ${dimmed ? 'rg-dim' : ''} ${selected ? 'rg-selected' : ''}`;
}

function aiFindingsFor(findings: readonly Finding[], flagName: string | null): Finding[] {
  return flagName === null
    ? []
    : findings.filter((finding) => finding.origin === 'llm' && finding.flagName === flagName);
}

const LAYERS = ['controller', 'service', 'repository', 'model', 'component', 'other'] as const;

export function FlagRadarPage() {
  const { scans, error, reload } = useScans();
  const [scanId, setScanId] = useState<string | null>(null);
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [focus, setFocus] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | FlagDependency['status']>('all');
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showRaw, setShowRaw] = useState(false);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  // Default to the newest scan that actually carries dependency data.
  useEffect(() => {
    if (!scans) return;
    setScanId(
      (current) =>
        current ??
        scans.find((scan) => scan.report.dependencies.length > 0)?.id ??
        scans[0]?.id ??
        null,
    );
  }, [scans]);

  const scan = scans?.find((candidate) => candidate.id === scanId) ?? null;
  const dependencies = useMemo(
    () => (scan ? filterDependencies(scan.report.dependencies, { query, status }) : []),
    [scan, query, status],
  );
  const effectiveFocus = dependencies.some((dependency) => dependency.flagKey === focus)
    ? focus
    : '';
  const layout = useMemo(
    () => buildDependencyRadar(dependencies, { focus: effectiveFocus || null }),
    [dependencies, effectiveFocus],
  );
  const nodesById = useMemo(() => new Map(layout.nodes.map((node) => [node.id, node])), [layout]);

  const focusId = hovered ?? selected;
  const related = useMemo(() => (focusId ? neighbours(layout, focusId) : null), [layout, focusId]);
  const selectedNode = selected ? (nodesById.get(selected) ?? null) : null;
  const selectedFlag =
    selectedNode?.kind === 'flag'
      ? (dependencies.find((dependency) => dependency.flagKey === selectedNode.flagKey) ?? null)
      : null;

  const resetView = (): void => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };
  const chooseFocus = (value: string): void => {
    setFocus(value);
    setSelected(null);
    resetView();
  };
  const onNodeActivate = (node: RadarNode): void => {
    setSelected(node.id);
    // In the overview, clicking a flag opens its full chain.
    if (node.kind === 'flag' && !effectiveFocus && node.flagKey) chooseFocus(node.flagKey);
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>): void => {
    drag.current = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    if (!drag.current) return;
    setPan({
      x: drag.current.px + event.clientX - drag.current.x,
      y: drag.current.py + event.clientY - drag.current.y,
    });
  };

  const header = (
    <PageHeader
      eyebrow="INTELLIGENCE / FLAGRADAR"
      title="FlagRadar"
      description="Where each flag is checked, who calls that code, and what the gated flow touches — from the CLI's static analysis."
      actions={
        <Link className="button button-ghost" to="/scans">
          Scan history
        </Link>
      }
    />
  );

  if (error) {
    return (
      <>
        {header}
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (scans === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={5} />
      </>
    );
  }
  if (scans.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No network to explore yet."
          description="Run flagdoctor graph (after flagdoctor login) or start a scan from this app to see how flags connect to your code."
          actions={
            <Link className="button button-primary" to="/scans/new">
              Start a Scan
            </Link>
          }
        />
      </>
    );
  }

  const scanPicker = (
    <label>
      Scan
      <select
        value={scanId ?? ''}
        onChange={(event) => {
          setScanId(event.target.value);
          chooseFocus('');
        }}
      >
        {scans.map((candidate) => (
          <option value={candidate.id} key={candidate.id}>
            {candidate.report.environment} · {new Date(candidate.importedAt).toLocaleString()}
          </option>
        ))}
      </select>
    </label>
  );

  if (!scan || scan.report.dependencies.length === 0) {
    return (
      <>
        {header}
        <section className="app-panel radar-controls">{scanPicker}</section>
        <EmptyState
          title="No dependency data in this scan"
          description="This report has no flag references, or was produced by an older FlagDoctor CLI. Re-run flagdoctor scan or graph with the current CLI."
        />
      </>
    );
  }

  const allDependencies = scan.report.dependencies;

  return (
    <>
      {header}

      <section className="app-panel radar-controls">
        <div className="filter-bar">
          {scanPicker}
          <label>
            Search
            <input
              type="search"
              value={query}
              placeholder="Flag, file, class, function"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as 'all' | FlagDependency['status'])
              }
            >
              <option value="all">All statuses</option>
              {(['matched', 'missing', 'archived', 'dynamic', 'unknown'] as const).map((value) => (
                <option value={value} key={value}>
                  {STATUS_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Focus flag
            <select value={effectiveFocus} onChange={(event) => chooseFocus(event.target.value)}>
              <option value="">All flags (overview)</option>
              {dependencies.map((dependency) => (
                <option value={dependency.flagKey} key={dependency.flagKey}>
                  {dependency.flagName ?? 'unresolved reference'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="radar-tabs" role="tablist" aria-label="View">
          {(['graph', 'list'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              className={`button ${view === value ? 'button-primary' : 'button-ghost'}`}
              onClick={() => setView(value)}
            >
              {value === 'graph' ? 'Graph' : 'List'}
            </button>
          ))}
          <p className="filter-count">
            {dependencies.length} of {allDependencies.length} flags · {layout.nodes.length} nodes ·{' '}
            {layout.edges.length} links
          </p>
        </div>
      </section>

      {dependencies.length === 0 ? (
        <EmptyState
          title="No matching flags"
          description="Try a different search or clear the status filter."
        />
      ) : view === 'list' ? (
        <section className="app-panel">
          <div className="dep-list">
            {dependencies.map((dependency) => (
              <DependencyCard
                dependency={dependency}
                key={dependency.flagKey}
                open={dependency.flagKey === effectiveFocus}
              />
            ))}
          </div>
        </section>
      ) : (
        <>
          <section className="app-panel radar-workspace">
            <div className="radar-toolbar">
              <span>
                {effectiveFocus
                  ? 'FULL CHAIN FOR ONE FLAG'
                  : 'OVERVIEW · CLICK A FLAG FOR ITS FULL CHAIN'}
              </span>
              <div>
                {effectiveFocus && (
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => chooseFocus('')}
                  >
                    ← All flags
                  </button>
                )}
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setZoom((value) => Math.min(2, value + 0.15))}
                  aria-label="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setZoom((value) => Math.max(0.4, value - 0.15))}
                  aria-label="Zoom out"
                >
                  −
                </button>
                <button type="button" className="button button-ghost" onClick={resetView}>
                  Reset / Fit
                </button>
              </div>
            </div>

            <svg
              className="radar-canvas"
              viewBox={`0 0 ${Math.max(layout.width, 640)} ${Math.max(layout.height, 300)}`}
              role="img"
              aria-label="Flag dependency graph"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerLeave={() => setHovered(null)}
            >
              <defs>
                <marker
                  id="rg-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto"
                >
                  <path d="M0 0 L8 4 L0 8 z" className="rg-arrow" />
                </marker>
              </defs>
              <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                {layout.edges.map((edge) => {
                  const path = edgePath(edge, nodesById);
                  if (!path) return null;
                  const dim =
                    related !== null && !(related.has(edge.source) && related.has(edge.target));
                  return (
                    <path
                      key={edge.id}
                      d={path}
                      className={`rg-edge ${edge.inferred ? 'rg-edge-inferred' : ''} ${dim ? 'rg-dim' : ''}`}
                      markerEnd={edge.inferred ? undefined : 'url(#rg-arrow)'}
                    />
                  );
                })}
                {layout.nodes.map((node) => (
                  <g
                    key={node.id}
                    className={nodeClass(
                      node,
                      related !== null && !related.has(node.id),
                      selected === node.id,
                    )}
                    transform={`translate(${node.x} ${node.y})`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${KIND_LABEL[node.kind]}: ${node.label}`}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(node.id)}
                    onBlur={() => setHovered(null)}
                    onClick={() => onNodeActivate(node)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onNodeActivate(node);
                      }
                    }}
                  >
                    <rect
                      width={NODE_WIDTH}
                      height={NODE_HEIGHT}
                      rx={node.kind === 'flag' ? 20 : 6}
                    />
                    <text x={12} y={17}>
                      {truncate(node.label, 26)}
                    </text>
                    <text x={12} y={31} className="rg-sub">
                      {truncate(node.layer ? `${node.layer} · ${node.sublabel}` : node.sublabel, 32)}
                    </text>
                  </g>
                ))}
              </g>
            </svg>

            <div className="radar-legend">
              {LAYERS.map((layer) => (
                <span key={layer}>
                  <i className={`rg-key rg-layer-${layer}`} /> {layer}
                </span>
              ))}
              <span>
                <i className="rg-key rg-status-matched" /> flag matched
              </span>
              <span>
                <i className="rg-key rg-status-missing" /> flag missing / archived
              </span>
              <span>
                <i className="rg-key rg-dashed" /> inferred from the name
              </span>
            </div>
          </section>

          <section className="app-panel">
            <div className="panel-head">
              <h2>Selected node</h2>
              <button
                type="button"
                className="button button-ghost"
                onClick={() => setSelected(null)}
                disabled={!selected}
              >
                Clear selection
              </button>
            </div>
            {selectedNode ? (
              <div className="radar-detail">
                <p className="panel-meta">
                  {KIND_LABEL[selectedNode.kind].toUpperCase()}
                  {selectedNode.layer ? ` · ${selectedNode.layer.toUpperCase()}` : ''}
                  {selectedNode.status ? ` · ${selectedNode.status.toUpperCase()}` : ''}
                </p>
                <h3>{selectedNode.label}</h3>
                {selectedNode.filePath && <p>{selectedNode.filePath}</p>}
                {selectedNode.kind === 'related' && (
                  <p>
                    Inferred from naming only ({selectedNode.sublabel}). It is not evidence that
                    this code calls the flag.
                  </p>
                )}
                {selectedFlag && aiFindingsFor(scan.report.findings, selectedFlag.flagName).length > 0 && (
                  <ul className="ai-findings">
                    {aiFindingsFor(scan.report.findings, selectedFlag.flagName).map((finding) => (
                      <li key={finding.id} className="ai-finding">
                        <SeverityBadge severity={finding.severity} /> AI: {finding.message}
                        {finding.suggestion && <p className="ai-suggestion">→ {finding.suggestion}</p>}
                      </li>
                    ))}
                  </ul>
                )}
                {selectedFlag && (
                  <p>
                    Checked in {selectedFlag.sites.length} place
                    {selectedFlag.sites.length === 1 ? '' : 's'} across {selectedFlag.files.length}{' '}
                    file{selectedFlag.files.length === 1 ? '' : 's'}. Open the List view for every
                    call site.
                  </p>
                )}
              </div>
            ) : (
              <EmptyState
                title="Select a node"
                description="Hover to highlight a chain; click a node to inspect it. Click a flag in the overview to see its full chain."
              />
            )}
          </section>
        </>
      )}

      <AiAnalysisPanel scan={scan} />

      <section className="app-panel">
        <div className="panel-head">
          <h2>Compiled dependency data</h2>
          <span className="panel-meta">What the AI analysis receives, plus findings</span>
        </div>
        <button
          type="button"
          className="button button-ghost"
          onClick={() => setShowRaw((value) => !value)}
        >
          {showRaw ? 'Hide' : 'Show'} compiled dependency JSON
        </button>
        {showRaw && (
          <>
            <CodeBlock label="dependencies[]" code={JSON.stringify(allDependencies, null, 2)} />
            <CopyButton value={JSON.stringify(allDependencies, null, 2)} label="COPY JSON" />
          </>
        )}
      </section>
    </>
  );
}
