import type { ComparisonHealth, EnvironmentScanInfo } from './helpers.js';

interface CompareHealthProps {
  readonly health: ComparisonHealth;
  readonly infos: readonly EnvironmentScanInfo[];
  readonly note: string;
}

export function CompareHealth({ health, infos, note }: CompareHealthProps) {
  const incomplete = infos.filter((info) => info.partial > 0 || info.failed > 0);
  const items = [
    { label: 'ERROR-LEVEL DIFFERENCES', value: health.errorDifferences, tone: 'danger' },
    { label: 'ONE-SIDED FINDINGS', value: health.oneSided, tone: 'info' },
    { label: 'ARCHIVED / DYNAMIC', value: health.archivedOrUnresolved, tone: 'warning' },
    { label: 'INCOMPLETE SCANS', value: health.incompleteScans, tone: 'warning' },
  ] as const;

  return (
    <section className="ec-section ec-health" aria-label="Comparison health">
      <div className="ec-health-items">
        {items.map((item) => (
          <div className={`ec-health-item ec-tone-${item.tone}`} key={item.label}>
            <strong>{item.value}</strong>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
      {incomplete.length > 0 && (
        <p className="ec-warning" role="status">
          {incomplete.map((info) => info.environment).join(' and ')} has incomplete scan data.
          Differences involving those environments are provisional.
        </p>
      )}
      <p className="ec-limitation" role="note">
        {note}
      </p>
    </section>
  );
}
