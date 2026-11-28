import type { GalaxyStats } from './galaxy.js';

interface RadarOverviewProps {
  readonly stats: GalaxyStats;
}

export function RadarOverview({ stats }: RadarOverviewProps) {
  const items = [
    {
      label: 'FEATURE FLAGS',
      value: stats.flags,
      tone: 'accent',
      hint: 'distinct flag identities',
    },
    { label: 'REFERENCES', value: stats.references, tone: 'neutral', hint: 'observed check sites' },
    { label: 'FILES', value: stats.files, tone: 'neutral', hint: 'files in the dependency map' },
    { label: 'MATCHED', value: stats.matched, tone: 'success', hint: 'present in the snapshot' },
    { label: 'MISSING', value: stats.missing, tone: 'danger', hint: 'absent from the snapshot' },
    {
      label: 'ARCHIVED / DYNAMIC',
      value: stats.archived + stats.dynamic,
      tone: 'warning',
      hint: `${stats.archived} archived · ${stats.dynamic} dynamic`,
    },
  ] as const;

  return (
    <section className="fr-overview" aria-label="Graph overview">
      {items.map((item) => (
        <div className={`fr-stat fr-stat-${item.tone}`} key={item.label} title={item.hint}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          <small>{item.hint}</small>
        </div>
      ))}
    </section>
  );
}
