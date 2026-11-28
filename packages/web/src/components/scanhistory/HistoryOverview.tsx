import type { StoredScan } from '../../services/scanService.js';
import { historyMetrics, share } from './helpers.js';

interface HistoryOverviewProps {
  readonly scans: readonly StoredScan[];
}

export function HistoryOverview({ scans }: HistoryOverviewProps) {
  const metrics = historyMetrics(scans);

  return (
    <section className="sh-section sh-overview" aria-label="Scan activity overview">
      <div className="sh-overview-head">
        <div>
          <p className="sh-kicker">ACTIVITY</p>
          <h2>History at a glance</h2>
        </div>
        <span className="sh-section-note">Counts derived from stored reports</span>
      </div>
      <div className="sh-metrics">
        <article className="sh-metric">
          <span>TOTAL REPORTS</span>
          <strong>{metrics.total}</strong>
          <small>All saved scans for this project</small>
        </article>
        <article className="sh-metric sh-metric-success">
          <span>COMPLETED</span>
          <strong>{metrics.completed}</strong>
          <div className="sh-meter" aria-hidden="true">
            <i style={{ width: `${share(metrics.completed, metrics.total)}%` }} />
          </div>
          <small>Scans that finished without partial sources</small>
        </article>
        <article className="sh-metric sh-metric-danger">
          <span>WITH FINDINGS</span>
          <strong>{metrics.withFindings}</strong>
          <div className="sh-meter" aria-hidden="true">
            <i style={{ width: `${share(metrics.withFindings, metrics.total)}%` }} />
          </div>
          <small>Reports containing at least one finding</small>
        </article>
        <article className="sh-metric sh-metric-warning">
          <span>NEEDS REVIEW</span>
          <strong>{metrics.needsReview}</strong>
          <div className="sh-meter" aria-hidden="true">
            <i style={{ width: `${share(metrics.needsReview, metrics.total)}%` }} />
          </div>
          <small>Partial or failed scans</small>
        </article>
      </div>
    </section>
  );
}
