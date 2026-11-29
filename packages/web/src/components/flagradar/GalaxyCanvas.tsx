import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { PlusButton } from '../ui/PlusButton.js';
import { edgeCurve, nodeRadius, type GalaxyLayout, type GalaxyNode } from './galaxy.js';

interface GalaxyCanvasProps {
  readonly layout: GalaxyLayout;
  readonly highlighted: ReadonlySet<string> | null;
  readonly selectedId: string | null;
  readonly hoveredId: string | null;
  readonly cameraTarget: string | null;
  readonly reducedMotion: boolean;
  readonly expandableIds: ReadonlySet<string>;
  readonly expandedIds: ReadonlySet<string>;
  readonly sharedIds: ReadonlySet<string>;
  readonly onToggleExpand: (id: string) => void;
  readonly onHover: (id: string | null) => void;
  readonly onSelect: (node: GalaxyNode) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function safeId(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, '_');
}

const STATUS_MARK: Record<string, string> = {
  matched: '✓',
  missing: '!',
  archived: '⏸',
  dynamic: '?',
  unknown: '·',
};

export function GalaxyCanvas({
  layout,
  highlighted,
  selectedId,
  hoveredId,
  cameraTarget,
  reducedMotion,
  expandableIds,
  expandedIds,
  sharedIds,
  onToggleExpand,
  onHover,
  onSelect,
}: GalaxyCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const zoomRef = useRef(1);
  const [viewport, setViewport] = useState({ width: 1000, height: 620 });
  const [zoom, setZoomState] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const setZoom = (value: number): void => {
    const next = clamp(value, 0.35, 1.6);
    zoomRef.current = next;
    setZoomState(next);
  };

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setViewport({ width: rect.width, height: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = (): void => {
    if (viewport.width <= 0 || viewport.height <= 0) return;
    const scale = clamp(
      Math.min((viewport.width - 96) / layout.width, (viewport.height - 96) / layout.height),
      0.35,
      1.25,
    );
    setZoom(scale);
    setPan({
      x: (viewport.width - layout.width * scale) / 2,
      y: (viewport.height - layout.height * scale) / 2,
    });
  };

  useEffect(() => {
    fit();
  }, [layout.width, layout.height, viewport.width, viewport.height]);

  useEffect(() => {
    if (!cameraTarget) return;
    const node = layout.nodes.find((item) => item.id === cameraTarget);
    if (!node) return;
    const next = Math.max(zoomRef.current, 0.85);
    setZoom(next);
    setPan({
      x: viewport.width / 2 - node.x * next,
      y: viewport.height / 2 - node.y * next,
    });
  }, [cameraTarget, viewport.width, viewport.height]);

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>): void => {
    dragRef.current = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>): void => {
    const drag = dragRef.current;
    if (!drag) return;
    setPan({ x: drag.px + event.clientX - drag.x, y: drag.py + event.clientY - drag.y });
  };

  const hoveredNode = hoveredId
    ? (layout.nodes.find((node) => node.id === hoveredId) ?? null)
    : null;
  const activeEdges = highlighted
    ? layout.edges.filter(
        (edge) => highlighted.has(edge.source) && highlighted.has(edge.target) && !edge.inferred,
      )
    : [];
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));

  return (
    <div className="fr-canvas-wrap" ref={containerRef}>
      <div className="fr-canvas-toolbar">
        <PlusButton ariaLabel="Zoom in" onClick={() => setZoom(zoom + 0.15)} />
        <button type="button" onClick={() => setZoom(zoom - 0.15)} aria-label="Zoom out">
          −
        </button>
        <button type="button" onClick={fit}>
          Fit
        </button>
        <span>{Math.round(zoom * 100)}%</span>
      </div>

      <svg
        className="fr-canvas"
        viewBox={`0 0 ${Math.max(viewport.width, 1)} ${Math.max(viewport.height, 1)}`}
        role="img"
        aria-label="Feature flag dependency network"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => onHover(null)}
        onWheel={(event) => setZoom(zoom + (event.deltaY < 0 ? 0.08 : -0.08))}
        onKeyDown={(event) => {
          if (event.key === '+' || event.key === '=') setZoom(zoom + 0.1);
          else if (event.key === '-') setZoom(zoom - 0.1);
          else if (event.key === '0') fit();
          else if (event.key === 'ArrowLeft')
            setPan((current) => ({ ...current, x: current.x + 40 }));
          else if (event.key === 'ArrowRight')
            setPan((current) => ({ ...current, x: current.x - 40 }));
          else if (event.key === 'ArrowUp')
            setPan((current) => ({ ...current, y: current.y + 40 }));
          else if (event.key === 'ArrowDown')
            setPan((current) => ({ ...current, y: current.y - 40 }));
        }}
      >
        <defs>
          <marker
            id="fr-arrow"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M0 0 L8 4 L0 8 z" className="fr-arrow" />
          </marker>
          {activeEdges.slice(0, 28).map((edge) => {
            const source = byId.get(edge.source);
            const target = byId.get(edge.target);
            if (!source || !target) return null;
            return (
              <path
                key={`path-${edge.id}`}
                id={`fr-path-${safeId(edge.id)}`}
                d={edgeCurve(source, target, edge.id).d}
                fill="none"
                stroke="none"
              />
            );
          })}
        </defs>

        <g
          className="fr-scene"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transition:
              reducedMotion || dragRef.current
                ? 'none'
                : 'transform 320ms cubic-bezier(0.2, 0.7, 0.2, 1)',
          }}
        >
          {layout.edges.map((edge) => {
            const source = byId.get(edge.source);
            const target = byId.get(edge.target);
            if (!source || !target) return null;
            const curve = edgeCurve(source, target, edge.id);
            const active = Boolean(
              highlighted && highlighted.has(edge.source) && highlighted.has(edge.target),
            );
            const dim = Boolean(highlighted && !active);
            return (
              <path
                key={edge.id}
                d={curve.d}
                className={[
                  'fr-edge',
                  `fr-edge-${edge.relation}`,
                  edge.inferred ? 'fr-edge-inferred' : '',
                  active ? 'fr-edge-active' : '',
                  dim ? 'fr-edge-dim' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                markerEnd={
                  edge.inferred || edge.relation === 'contains' ? undefined : 'url(#fr-arrow)'
                }
              />
            );
          })}

          {!reducedMotion &&
            activeEdges.slice(0, 28).map((edge, index) => (
              <circle key={`particle-${edge.id}`} r={2.6} className="fr-particle">
                <animateMotion
                  dur={`${2 + (index % 4) * 0.4}s`}
                  begin={`${(index % 8) * 0.18}s`}
                  repeatCount="indefinite"
                >
                  <mpath href={`#fr-path-${safeId(edge.id)}`} />
                </animateMotion>
              </circle>
            ))}

          {layout.nodes.map((node) => {
            const dim = Boolean(highlighted && !highlighted.has(node.id));
            const selected = selectedId === node.id;
            const active = hoveredId === node.id || selected;
            const radius = nodeRadius(node.kind);
            const showFull = zoom >= 0.82 || node.kind === 'flag';
            const classes = [
              'fr-node',
              `fr-node-${node.kind}`,
              node.status ? `fr-status-${node.status}` : '',
              dim ? 'fr-dim' : '',
              selected ? 'fr-selected' : '',
              active ? 'fr-active' : '',
              sharedIds.has(node.id) ? 'fr-shared' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <g
                key={node.id}
                className={classes}
                transform={`translate(${node.x} ${node.y})`}
                tabIndex={0}
                role="button"
                aria-label={`${node.kind}: ${node.label}`}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseEnter={() => onHover(node.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(node.id)}
                onBlur={() => onHover(null)}
                onClick={() => onSelect(node)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(node);
                  }
                }}
              >
                {node.kind === 'flag' ? (
                  <>
                    <circle r={radius + 12} className="fr-node-halo" />
                    <circle r={radius} className="fr-node-core" />
                    <text className="fr-node-mark" textAnchor="middle" y={6}>
                      {STATUS_MARK[node.status ?? 'unknown']}
                    </text>
                    <text
                      className="fr-node-title fr-flag-title"
                      textAnchor="middle"
                      y={radius + 22}
                    >
                      {truncate(node.label, 24)}
                    </text>
                    <text className="fr-node-sub" textAnchor="middle" y={radius + 38}>
                      {node.references} refs · {node.files} files
                    </text>
                  </>
                ) : (
                  <>
                    {node.kind === 'class' ? (
                      <polygon
                        className="fr-node-shape"
                        points={`0,${-radius} ${radius},0 0,${radius} ${-radius},0`}
                      />
                    ) : node.kind === 'file' ||
                      node.kind === 'directory' ||
                      node.kind === 'repository' ||
                      node.kind === 'related' ? (
                      <rect
                        className="fr-node-shape"
                        x={-radius * 1.7}
                        y={-radius * 0.72}
                        width={radius * 3.4}
                        height={radius * 1.44}
                        rx={node.kind === 'related' ? 3 : 7}
                      />
                    ) : (
                      <circle className="fr-node-shape" r={radius} />
                    )}
                    {showFull && (
                      <>
                        <text className="fr-node-title" textAnchor="middle" y={4}>
                          {truncate(node.label, node.kind === 'check' ? 14 : 20)}
                        </text>
                        <text className="fr-node-sub" textAnchor="middle" y={radius + 15}>
                          {truncate(node.sublabel, 24)}
                        </text>
                      </>
                    )}
                  </>
                )}
                {expandableIds.has(node.id) && (
                  <g
                    className="fr-expand-control"
                    role="button"
                    tabIndex={0}
                    aria-label={`${expandedIds.has(node.id) ? 'Collapse' : 'Expand'} ${node.label}`}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleExpand(node.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        event.stopPropagation();
                        onToggleExpand(node.id);
                      }
                    }}
                  >
                    <circle cx={radius * 0.95} cy={-radius * 0.95} r={9} />
                    <text x={radius * 0.95} y={-radius * 0.95 + 4} textAnchor="middle">
                      {expandedIds.has(node.id) ? '−' : '+'}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {hoveredNode && (
        <div
          className="fr-tooltip"
          style={{
            left: clamp(hoveredNode.x * zoom + pan.x + 16, 8, Math.max(8, viewport.width - 236)),
            top: clamp(hoveredNode.y * zoom + pan.y + 16, 8, Math.max(8, viewport.height - 120)),
          }}
        >
          <strong>{hoveredNode.label}</strong>
          <span>{hoveredNode.kind}</span>
          <small>{hoveredNode.sublabel}</small>
          {hoveredNode.kind === 'check' && (
            <small>
              {hoveredNode.sdk} · {hoveredNode.method} · {hoveredNode.resolution}
            </small>
          )}
        </div>
      )}

      <svg
        className="fr-minimap"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        aria-label="Graph minimap"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const x = ((event.clientX - rect.left) / rect.width) * layout.width;
          const y = ((event.clientY - rect.top) / rect.height) * layout.height;
          setPan({ x: viewport.width / 2 - x * zoom, y: viewport.height / 2 - y * zoom });
        }}
      >
        <rect width={layout.width} height={layout.height} className="fr-minimap-bg" />
        {layout.nodes.map((node) => (
          <circle
            key={node.id}
            cx={node.x}
            cy={node.y}
            r={node.kind === 'flag' ? 18 : 9}
            className={`fr-minimap-dot fr-minimap-${node.kind}${
              node.status ? ` fr-minimap-status-${node.status}` : ''
            }`}
          />
        ))}
        <rect
          x={-pan.x / zoom}
          y={-pan.y / zoom}
          width={viewport.width / zoom}
          height={viewport.height / zoom}
          className="fr-minimap-view"
        />
      </svg>
    </div>
  );
}
