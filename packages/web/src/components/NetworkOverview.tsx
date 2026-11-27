import { useMemo, useState } from 'react';
import { useInView } from '../hooks/useInView.js';
import { useScrollProgress } from '../hooks/useScrollProgress.js';

interface RadarNode {
  readonly id: string;
  readonly label: string;
  readonly kind: 'repository' | 'file' | 'flag' | 'environment';
  readonly state: 'healthy' | 'missing' | 'archived' | 'dynamic' | 'source';
  readonly x: number;
  readonly y: number;
  readonly detail: string;
}

const nodes: readonly RadarNode[] = [
  {
    id: 'repo',
    label: 'flagops/web',
    kind: 'repository',
    state: 'source',
    x: 96,
    y: 252,
    detail: 'Repository root with three scanned source files.',
  },
  {
    id: 'checkout',
    label: 'checkout.ts',
    kind: 'file',
    state: 'source',
    x: 238,
    y: 118,
    detail: 'TypeScript file with two literal flag references.',
  },
  {
    id: 'theme',
    label: 'theme.ts',
    kind: 'file',
    state: 'source',
    x: 236,
    y: 372,
    detail: 'TypeScript file with a typed getValue call.',
  },
  {
    id: 'new',
    label: 'new_checkout',
    kind: 'flag',
    state: 'missing',
    x: 452,
    y: 96,
    detail: 'FD001 · absent from the selected environment snapshot.',
  },
  {
    id: 'font',
    label: 'font_size',
    kind: 'flag',
    state: 'archived',
    x: 462,
    y: 246,
    detail: 'FD002 · archived flag still referenced in code.',
  },
  {
    id: 'runtime',
    label: 'runtime_key',
    kind: 'flag',
    state: 'dynamic',
    x: 452,
    y: 386,
    detail: 'FD006 · dynamically resolved reference, informational only.',
  },
  {
    id: 'env',
    label: 'production',
    kind: 'environment',
    state: 'healthy',
    x: 694,
    y: 246,
    detail: 'Conceptual Flagsmith environment snapshot.',
  },
];

const links: ReadonlyArray<readonly [string, string]> = [
  ['repo', 'checkout'],
  ['repo', 'theme'],
  ['checkout', 'new'],
  ['checkout', 'runtime'],
  ['theme', 'font'],
  ['new', 'env'],
  ['font', 'env'],
  ['runtime', 'env'],
];

export function NetworkOverview() {
  const { ref, inView } = useInView<HTMLDivElement>(0.12);
  const { ref: scrollRef, progress } = useScrollProgress<HTMLElement>();
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<RadarNode | null>(null);

  const related = useMemo(() => {
    const focus = hovered ?? selected?.id ?? null;
    if (!focus) return new Set<string>();
    const set = new Set<string>([focus]);
    for (const [from, to] of links) {
      if (from === focus) set.add(to);
      if (to === focus) set.add(from);
    }
    return set;
  }, [hovered, selected]);

  const nodeById = (id: string): RadarNode => nodes.find((node) => node.id === id)!;
  const rotation = progress * 6 - 3;

  return (
    <section className={`section radar ${inView ? 'is-visible' : ''}`} id="radar" ref={scrollRef}>
      <div className="section-heading" ref={ref}>
        <p className="section-index">06 / FLAGRADAR</p>
        <h2>
          See the relationships behind every flag.
          <br />
          <span className="text-dim">Explore the network.</span>
        </h2>
        <p className="section-lede">
          Trace a reference from repository to file to flag to environment. Hover to isolate a path;
          click to inspect a node.
        </p>
      </div>

      <div className="radar-frame radar-explorer">
        <div className="radar-sweep" aria-hidden="true" />
        <svg
          viewBox="0 0 780 500"
          role="img"
          aria-label="Conceptual feature flag relationship network"
        >
          <defs>
            <pattern id="radar-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke="rgba(150,190,160,0.08)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="780" height="500" fill="url(#radar-grid)" />
          <g
            className="radar-graph"
            style={{
              transform: `rotate(${rotation}deg) scale(${1 + progress * 0.02})`,
              transformOrigin: '390px 250px',
            }}
          >
            <circle cx="694" cy="246" r="180" className="radar-ring" />
            <circle cx="694" cy="246" r="110" className="radar-ring" />
            {links.map(([from, to]) => {
              const a = nodeById(from);
              const b = nodeById(to);
              const active = related.has(from) && related.has(to);
              return (
                <line
                  key={`${from}-${to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className={`radar-link ${active ? 'link-active' : ''} ${related.size > 0 && !active ? 'link-dim' : ''}`}
                />
              );
            })}
            {nodes.map((node) => {
              const isRelated = related.size === 0 || related.has(node.id);
              return (
                <g
                  key={node.id}
                  className={`radar-node radar-${node.kind} state-${node.state} ${isRelated ? '' : 'node-dim'} ${selected?.id === node.id ? 'node-selected' : ''}`}
                  tabIndex={0}
                  role="button"
                  aria-label={`${node.label}: ${node.detail}`}
                  onMouseEnter={() => setHovered(node.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(node.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => setSelected(node)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelected(node);
                    }
                  }}
                >
                  {node.kind === 'repository' || node.kind === 'file' ? (
                    <rect
                      x={node.x - 68}
                      y={node.y - 14}
                      width="136"
                      height="28"
                      rx="4"
                      className="radar-node-box"
                    />
                  ) : (
                    <circle cx={node.x - 8} cy={node.y} r="8" className="radar-node-dot" />
                  )}
                  <text x={node.x} y={node.y + 4} className="radar-node-text">
                    {node.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        <div className="radar-legend">
          <span>
            <i className="state-matched" /> MATCHED
          </span>
          <span>
            <i className="state-missing" /> MISSING
          </span>
          <span>
            <i className="state-archived" /> ARCHIVED
          </span>
          <span>
            <i className="state-dynamic" /> DYNAMIC
          </span>
        </div>
      </div>

      {selected && (
        <aside className="radar-detail" aria-live="polite">
          <button type="button" onClick={() => setSelected(null)}>
            CLOSE ×
          </button>
          <p className="radar-detail-kind">{selected.kind.toUpperCase()}</p>
          <h3>{selected.label}</h3>
          <p>{selected.detail}</p>
        </aside>
      )}
      <p className="illustrative radar-note">
        Conceptual FlagRadar demonstration. The dashboard is not a shipped product surface.
      </p>
    </section>
  );
}
