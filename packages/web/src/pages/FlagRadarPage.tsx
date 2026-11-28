import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, LoadingSkeleton, PageHeader, SeverityBadge } from '../components/app/ui.js';
import { listScans } from '../services/scanService.js';
import {
  buildRadarGraph,
  filterGraph,
  type RadarGraph,
  type RadarNode,
  type RadarState,
} from '../services/radarService.js';

const columns: Record<RadarNode['type'], number> = {
  repository: 120,
  file: 360,
  flag: 620,
  environment: 880,
};

function positions(nodes: RadarNode[]): Map<string, { x: number; y: number }> {
  const map = new Map<string, { x: number; y: number }>();
  const byType: Record<RadarNode['type'], RadarNode[]> = {
    repository: [],
    file: [],
    flag: [],
    environment: [],
  };
  for (const node of nodes) byType[node.type].push(node);
  for (const [type, group] of Object.entries(byType) as Array<[RadarNode['type'], RadarNode[]]>) {
    const spacing = Math.max(46, Math.min(110, 540 / Math.max(1, group.length)));
    group.forEach((node, index) => {
      map.set(node.id, {
        x: columns[type],
        y: 40 + index * spacing + (group.length === 1 ? 240 : 0),
      });
    });
  }
  return map;
}

export function FlagRadarPage() {
  const [searchParams] = useSearchParams();
  const [graph, setGraph] = useState<RadarGraph | null>(null);
  const [query, setQuery] = useState(searchParams.get('repo') ?? '');
  const [stateFilter, setStateFilter] = useState<'all' | RadarState>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | RadarNode['type']>('all');
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    setGraph(buildRadarGraph(listScans()));
  }, []);

  const filtered = useMemo(
    () => (graph ? filterGraph(graph, { query, state: stateFilter, type: typeFilter }) : null),
    [graph, query, stateFilter, typeFilter],
  );
  const layout = useMemo(() => (filtered ? positions(filtered.nodes) : new Map()), [filtered]);

  const focusId = hovered ?? selected;
  const relatedNodes = useMemo(() => {
    if (!filtered || !focusId) return new Set<string>();
    const ids = new Set<string>([focusId]);
    for (const edge of filtered.edges) {
      if (edge.source === focusId) ids.add(edge.target);
      if (edge.target === focusId) ids.add(edge.source);
    }
    return ids;
  }, [filtered, focusId]);

  const selectedNode = filtered?.nodes.find((node) => node.id === selected) ?? null;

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
  const onPointerUp = (): void => {
    drag.current = null;
  };

  const resetView = (): void => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  if (graph === null) {
    return (
      <>
        <PageHeader
          eyebrow="INTELLIGENCE / FLAGRADAR"
          title="FlagRadar"
          description="Explore the relationships between your code and feature-flag environments."
        />
        <LoadingSkeleton rows={5} />
      </>
    );
  }

  if (graph.nodes.length === 0) {
    return (
      <>
        <PageHeader
          eyebrow="INTELLIGENCE / FLAGRADAR"
          title="FlagRadar"
          description="Explore the relationships between your code and feature-flag environments."
        />
        <EmptyState
          title="No network to explore yet."
          description="Run a scan and import its JSON report to discover feature-flag relationships across your codebase."
          actions={
            <Link className="button button-primary" to="/scans/new">
              Start a Scan
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="INTELLIGENCE / FLAGRADAR"
        title="FlagRadar"
        description="Explore the relationships between your code and feature-flag environments."
        actions={
          <Link className="button button-ghost" to="/scans">
            Scan history
          </Link>
        }
      />

      <section className="app-panel radar-controls">
        <div className="filter-bar">
          <label>
            Search
            <input
              type="search"
              value={query}
              placeholder="Flag, file, repository"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            State
            <select
              value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value as 'all' | RadarState)}
            >
              <option value="all">All states</option>
              {['matched', 'missing', 'archived', 'warning', 'dynamic', 'provisional'].map(
                (value) => (
                  <option value={value} key={value}>
                    {value}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            Node type
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as 'all' | RadarNode['type'])}
            >
              <option value="all">All nodes</option>
              {['repository', 'file', 'flag', 'environment'].map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="filter-count">
          {filtered?.nodes.length ?? 0} nodes · {filtered?.edges.length ?? 0} relationships
        </p>
      </section>

      <section className="app-panel radar-workspace">
        <div className="radar-toolbar">
          <span>GRAPH VIEW · ILLUSTRATIVE LAYOUT FROM REAL REPORT DATA</span>
          <div>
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
              onClick={() => setZoom((value) => Math.max(0.5, value - 0.15))}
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
          viewBox="0 0 1000 600"
          role="img"
          aria-label="Feature flag relationship network"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHovered(null)}
        >
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
            {filtered?.edges.map((edge) => {
              const from = layout.get(edge.source);
              const to = layout.get(edge.target);
              if (!from || !to) return null;
              const active = !focusId || edge.source === focusId || edge.target === focusId;
              return (
                <line
                  key={edge.id}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  className={`radar-edge radar-edge-${edge.state} ${active ? '' : 'radar-dim'}`}
                />
              );
            })}
            {filtered?.nodes.map((node) => {
              const point = layout.get(node.id);
              if (!point) return null;
              const dimmed = focusId && !relatedNodes.has(node.id);
              return (
                <g
                  key={node.id}
                  className={`radar-node radar-node-${node.state} ${dimmed ? 'radar-dim' : ''} ${selected === node.id ? 'radar-selected' : ''}`}
                  transform={`translate(${point.x} ${point.y})`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${node.type}: ${node.label}, ${node.state}`}
                  onMouseEnter={() => setHovered(node.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(node.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => setSelected(node.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelected(node.id);
                    }
                  }}
                >
                  {node.type === 'repository' || node.type === 'environment' ? (
                    <rect x="-70" y="-14" width="140" height="28" rx="5" />
                  ) : (
                    <circle r="9" />
                  )}
                  <text
                    x={node.type === 'flag' || node.type === 'file' ? 16 : 0}
                    y="4"
                    textAnchor={node.type === 'flag' || node.type === 'file' ? 'start' : 'middle'}
                  >
                    {node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="radar-legend">
          <span>
            <i className="radar-matched" /> Matched
          </span>
          <span>
            <i className="radar-missing" /> FD001 missing
          </span>
          <span>
            <i className="radar-archived" /> FD002 archived
          </span>
          <span>
            <i className="radar-warning" /> FD004 type
          </span>
          <span>
            <i className="radar-dynamic" /> FD006 dynamic
          </span>
          <span>
            <i className="radar-provisional" /> Provisional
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
              {selectedNode.type.toUpperCase()} · {selectedNode.state.toUpperCase()}
            </p>
            <h3>{selectedNode.label}</h3>
            <p>{selectedNode.detail}</p>
            <SeverityBadge
              severity={
                selectedNode.state === 'warning'
                  ? 'warning'
                  : selectedNode.state === 'dynamic'
                    ? 'info'
                    : 'error'
              }
            />
            <Link className="panel-link" to={`/scans/${selectedNode.scanId}`}>
              Open source scan →
            </Link>
          </div>
        ) : (
          <EmptyState
            title="Select a node"
            description="Hover to highlight relationships; click a node to inspect its metadata."
          />
        )}
      </section>

      <section className="app-panel">
        <div className="panel-head">
          <h2>Accessible node list</h2>
          <span className="panel-meta">Same data as the graph</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Label</th>
                <th>State</th>
                <th>Scan</th>
              </tr>
            </thead>
            <tbody>
              {filtered?.nodes.map((node) => (
                <tr key={node.id}>
                  <td data-label="TYPE">{node.type}</td>
                  <td data-label="LABEL">{node.label}</td>
                  <td data-label="STATE">{node.state}</td>
                  <td data-label="SCAN">
                    <Link to={`/scans/${node.scanId}`}>Open</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
