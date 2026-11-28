import { Link } from 'react-router-dom';
import type { StoredScan } from '../../services/scanService.js';
import { formatScanTime, severityCounts } from './metrics.js';

interface RecentScansProps {
  readonly scans: readonly StoredScan[];
}

const STATUS_LABEL: Record<StoredScan['report']['status'], string> = {
  completed: 'Completed',
  partial: 'Partial',
  failed: 'Failed',
};

export function RecentScans({ scans }: RecentScansProps) {
  const rows = scans.slice(0, 8);
  return (
    <section className="dash-section" aria-label="Recent scans">
      <div className="dash-section-head">
        <div>
          <p className="dash-kicker">ACTIVITY</p>
          <h2>Recent scans</h2>
        </div>
        <Link className="dash-section-action" to="/scans">
          View all scans <span aria-hidden="true">→</span>
        </Link>
      </div>

      <div className="dash-scan-head" aria-hidden="true">
        <span>Status</span>
        <span>Scanned</span>
        <span>Project / environment</span>
        <span>Findings</span>
        <span />
      </div>

      <div className="dash-scan-list">
        {rows.map((scan) => {
          const when = formatScanTime(scan.importedAt);
          const severities = severityCounts(scan.report);
          return (
            <Link
              className="dash-scan-row"
              to={`/scans/${scan.id}`}
              key={scan.id}
              aria-label={`Inspect ${scan.report.environment} scan from ${when.date}`}
            >
              <span className="dash-scan-status" data-label="STATUS">
                <i
                  className={`dash-status-dot dash-status-${scan.report.status}`}
                  aria-hidden="true"
                />
                <span>{STATUS_LABEL[scan.report.status]}</span>
              </span>
              <span className="dash-scan-time" data-label="SCANNED">
                <strong>{when.date}</strong>
                <small>{when.time}</small>
              </span>
              <span className="dash-scan-context" data-label="PROJECT / ENVIRONMENT">
                <strong>{scan.report.project?.name ?? 'Unknown project'}</strong>
                <small>{scan.report.environment || 'Environment not recorded'}</small>
              </span>
              <span className="dash-scan-findings" data-label="FINDINGS">
                <i className="dash-mini-dot dash-dot-error" aria-hidden="true" />
                {severities.error}
                <i className="dash-mini-dot dash-dot-warning" aria-hidden="true" />
                {severities.warning}
                <i className="dash-mini-dot dash-dot-info" aria-hidden="true" />
                {severities.info}
                <strong>{scan.report.summary.total}</strong>
              </span>
              <span className="dash-scan-inspect" aria-hidden="true">
                Inspect →
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
