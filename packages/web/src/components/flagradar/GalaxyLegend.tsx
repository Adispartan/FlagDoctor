const NODE_LEGEND = [
  { label: 'Feature flag', className: 'fr-key-flag' },
  { label: 'Check site', className: 'fr-key-check' },
  { label: 'Function', className: 'fr-key-function' },
  { label: 'File', className: 'fr-key-file' },
  { label: 'Directory', className: 'fr-key-directory' },
  { label: 'Related (inferred)', className: 'fr-key-related' },
] as const;

const STATUS_LEGEND = [
  { label: 'Matched', className: 'fr-key-matched' },
  { label: 'Missing', className: 'fr-key-missing' },
  { label: 'Archived', className: 'fr-key-archived' },
  { label: 'Dynamic', className: 'fr-key-dynamic' },
] as const;

export function GalaxyLegend() {
  return (
    <aside className="fr-legend" aria-label="Graph legend">
      <div>
        <p>NODES</p>
        {NODE_LEGEND.map((item) => (
          <span key={item.label}>
            <i className={item.className} aria-hidden="true" /> {item.label}
          </span>
        ))}
      </div>
      <div>
        <p>FLAG STATUS</p>
        {STATUS_LEGEND.map((item) => (
          <span key={item.label}>
            <i className={item.className} aria-hidden="true" /> {item.label}
          </span>
        ))}
      </div>
      <div>
        <p>EDGES</p>
        <span>
          <i className="fr-key-edge" aria-hidden="true" /> direct reference
        </span>
        <span>
          <i className="fr-key-edge-calls" aria-hidden="true" /> caller / callee
        </span>
        <span>
          <i className="fr-key-edge-shared" aria-hidden="true" /> shared file / hierarchy
        </span>
        <span>
          <i className="fr-key-edge-inferred" aria-hidden="true" /> inferred from naming
        </span>
      </div>
    </aside>
  );
}
