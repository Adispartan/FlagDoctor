import { useInView } from '../hooks/useInView.js';

const fileNodes = [
  { x: 90, y: 120, label: 'checkout.ts' },
  { x: 95, y: 250, label: 'ui.ts' },
  { x: 105, y: 380, label: 'theme.ts' },
];
const flagNodes = [
  { x: 360, y: 90, label: 'new_checkout', state: 'missing' },
  { x: 370, y: 210, label: 'legacy_banner', state: 'archived' },
  { x: 360, y: 330, label: 'font_size', state: 'matched' },
  { x: 375, y: 440, label: 'runtime_key', state: 'dynamic' },
];
const envNode = { x: 690, y: 260, label: 'production' };

const connections: Array<[number, number]> = [
  [0, 0],
  [1, 1],
  [2, 2],
  [0, 3],
];

export function NetworkOverview() {
  const { ref, inView } = useInView<HTMLElement>(0.15);

  return (
    <section className={`section radar ${inView ? 'is-visible' : ''}`} id="radar" ref={ref}>
      <div className="section-heading">
        <p className="section-index">04 / RELATIONSHIP MAP</p>
        <h2>
          Every reference has a destination.
          <br />
          <span className="text-dim">See the network.</span>
        </h2>
      </div>

      <div className="radar-frame">
        <div className="radar-sweep" aria-hidden="true" />
        <svg
          viewBox="0 0 780 520"
          role="img"
          aria-label="Conceptual map of repository files, feature flags, and a Flagsmith environment"
        >
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke="rgba(150,190,160,0.08)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="780" height="520" fill="url(#grid)" />
          <circle cx="690" cy="260" r="190" className="radar-ring" />
          <circle cx="690" cy="260" r="120" className="radar-ring" />
          <circle cx="690" cy="260" r="54" className="radar-ring" />

          {connections.map(([fileIndex, flagIndex], index) => (
            <path
              key={`src-${index}`}
              d={`M${fileNodes[fileIndex]!.x + 70} ${fileNodes[fileIndex]!.y} C 220 ${fileNodes[fileIndex]!.y}, 250 ${flagNodes[flagIndex]!.y}, ${flagNodes[flagIndex]!.x - 92} ${flagNodes[flagIndex]!.y}`}
              className="radar-link"
              style={{ transitionDelay: `${index * 130}ms` }}
            />
          ))}
          <path d="M460 320 C 540 320, 570 260, 640 260" className="radar-link env-link" />

          {fileNodes.map((node, index) => (
            <g
              key={node.label}
              className="radar-node-group"
              style={{ transitionDelay: `${index * 90}ms` }}
            >
              <rect
                x={node.x - 58}
                y={node.y - 13}
                width="116"
                height="26"
                className="radar-node-box"
              />
              <text x={node.x} y={node.y + 4} className="radar-node-text">
                {node.label}
              </text>
            </g>
          ))}

          {flagNodes.map((node, index) => (
            <g
              key={node.label}
              className="radar-node-group"
              style={{ transitionDelay: `${index * 110 + 200}ms` }}
            >
              <circle
                cx={node.x - 8}
                cy={node.y}
                r="5"
                className={`radar-dot state-${node.state}`}
              />
              <text x={node.x} y={node.y + 4} className="radar-node-text">
                {node.label}
              </text>
            </g>
          ))}

          <g>
            <circle cx={envNode.x - 12} cy={envNode.y} r="9" className="radar-env-core" />
            <text x={envNode.x + 2} y={envNode.y - 18} className="radar-node-text env-text">
              {envNode.label}
            </text>
            <text x={envNode.x + 2} y={envNode.y + 30} className="radar-node-meta">
              FLAGSMITH SNAPSHOT
            </text>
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
      <p className="illustrative radar-note">
        Conceptual homepage visualization. The FlagRadar dashboard is planned, not a shipped product
        surface.
      </p>
    </section>
  );
}
