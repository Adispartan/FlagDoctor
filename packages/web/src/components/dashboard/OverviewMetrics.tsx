import { StatusBadge } from '../app/ui.js';
import type { StoredScan } from '../../services/scanService.js';
import { fileCounts, formatScanTime, severityCounts, share, statusCounts } from './metrics.js';

interface OverviewMetricsProps {
  readonly scans: readonly StoredScan[];
}

export function OverviewMetrics({ scans }: OverviewMetricsProps) {
  const latest = scans[0]!;
  const statuses = statusCounts(scans);
  const severities = severityCounts(latest.report);
  const files = fileCounts(latest.report);
  const fetched = latest.report.fetchedAt
    ? formatScanTime(latest.report.fetchedAt)
    : { date: 'Snapshot unavailable', time: '' };
  const recentStatuses = scans.slice(0, 8).reverse();

  return (
    <section className="dash-section" aria-label="Overview metrics">
      <div className="dash-section-head">
        <div>
          <p className="dash-kicker">OVERVIEW</p>
          <h2>Current state</h2>
        </div>
        <span className="dash-section-note">
          Derived from {scans.length} real report{scans.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="dash-metrics">
        <article className="dash-metric dash-metric-reports">
          <p className="dash-metric-label">SCAN REPORTS</p>
          <strong className="dash-metric-value">{scans.length}</strong>
          <div className="dash-bar" aria-hidden="true">
            <span
              className="dash-bar-completed"
              style={{ width: `${share(statuses.completed, scans.length)}%` }}
            />
            <span
              className="dash-bar-partial"
              style={{ width: `${share(statuses.partial, scans.length)}%` }}
            />
            <span
              className="dash-bar-failed"
              style={{ width: `${share(statuses.failed, scans.length)}%` }}
            />
          </div>
          <p className="dash-metric-foot">
            {statuses.completed} completed · {statuses.partial} partial · {statuses.failed} failed
          </p>
        </article>

        <article className="dash-metric dash-metric-status">
          <p className="dash-metric-label">LATEST STATUS</p>
          <div className="dash-metric-status-value">
            <StatusBadge status={latest.report.status} />
          </div>
          <div className="dash-status-trail" aria-hidden="true">
            {recentStatuses.map((scan) => (
              <span key={scan.id} className={`dash-trail-dot dash-status-${scan.report.status}`} />
            ))}
          </div>
          <p className="dash-metric-foot">
            {fetched.date}
            {fetched.time ? ` · ${fetched.time}` : ''}
          </p>
        </article>

        <article className="dash-metric dash-metric-findings">
          <p className="dash-metric-label">LATEST FINDINGS</p>
          <strong className="dash-metric-value">{severities.total}</strong>
          <div className="dash-severity-row">
            <span className="sev-error">{severities.error} errors</span>
            <span className="sev-warning">{severities.warning} warnings</span>
            <span className="sev-info">{severities.info} info</span>
          </div>
          <div className="dash-bar" aria-hidden="true">
            <span
              className="dash-bar-error"
              style={{ width: `${share(severities.error, severities.total)}%` }}
            />
            <span
              className="dash-bar-warning"
              style={{ width: `${share(severities.warning, severities.total)}%` }}
            />
            <span
              className="dash-bar-info"
              style={{ width: `${share(severities.info, severities.total)}%` }}
            />
          </div>
        </article>

        <article className="dash-metric dash-metric-files">
          <p className="dash-metric-label">FILES ANALYZED</p>
          <strong className="dash-metric-value">{files.scanned}</strong>
          <div className="dash-bar" aria-hidden="true">
            <span className="dash-bar-scanned" style={{ width: `${files.scannedPercent}%` }} />
          </div>
          <p className="dash-metric-foot">
            {files.skipped} skipped · {files.scannedPercent}% of discovered files scanned
          </p>
        </article>
      </div>
    </section>
  );
}
