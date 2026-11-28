import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { StoredScan } from '../../services/scanService.js';
import { formatExact, formatRelative } from './helpers.js';

interface ScanListProps {
  readonly scans: readonly StoredScan[];
}

const STATUS_TITLE: Record<StoredScan['report']['status'], string> = {
  completed: 'The scan finished without partial source analysis.',
  partial: 'Some source files could not be read or parsed; findings may be incomplete.',
  failed: 'The Flagsmith snapshot could not be fetched or the report failed.',
};

export function ScanList({ scans }: ScanListProps) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <section className="sh-section" aria-label="Scan records">
      <div className="sh-section-head">
        <div>
          <p className="sh-kicker">REPORTS</p>
          <h2>Scan records</h2>
        </div>
        <span className="sh-section-note">Open a report to inspect its findings</span>
      </div>

      <div className="sh-list">
        {scans.map((scan) => {
          const report = scan.report;
          const summary = report.summary;
          const isOpen = expanded === scan.id;
          return (
            <article className={isOpen ? 'sh-row sh-row-open' : 'sh-row'} key={scan.id}>
              <div className="sh-row-main">
                <div className="sh-scan-status">
                  <span
                    className={`sh-status-dot sh-status-${report.status}`}
                    title={STATUS_TITLE[report.status]}
                    aria-hidden="true"
                  />
                  <span className="sh-status-label">{report.status}</span>
                </div>

                <div className="sh-scan-identity">
                  <strong title={report.repository ?? 'No repository recorded'}>
                    {report.repository ?? 'No repository recorded'}
                  </strong>
                  <small title={scan.id}>ID {scan.id.slice(0, 8)}</small>
                </div>

                <div className="sh-scan-context">
                  <span title={report.project?.name ?? 'Unknown project'}>
                    {report.project?.name ?? 'Unknown project'}
                  </span>
                  <small>{report.environment || 'Environment not recorded'}</small>
                </div>

                <div className="sh-scan-time" title={formatExact(scan.importedAt)}>
                  <strong>{formatRelative(scan.importedAt)}</strong>
                  <small>{formatExact(scan.importedAt)}</small>
                </div>

                <div className="sh-severities" aria-label={`${summary.total} findings`}>
                  <span className="sh-sev sh-sev-error" title="Errors">
                    {summary.errors}
                  </span>
                  <span className="sh-sev sh-sev-warning" title="Warnings">
                    {summary.warnings}
                  </span>
                  <span className="sh-sev sh-sev-info" title="Informational">
                    {summary.info}
                  </span>
                  <strong className={summary.total > 0 ? 'sh-total sh-total-alert' : 'sh-total'}>
                    {summary.total}
                  </strong>
                </div>

                <div className="sh-row-actions">
                  <button
                    type="button"
                    className="sh-detail-button"
                    aria-expanded={isOpen}
                    aria-controls={`scan-preview-${scan.id}`}
                    onClick={() => setExpanded(isOpen ? null : scan.id)}
                  >
                    {isOpen ? 'Hide' : 'Details'}
                  </button>
                  <Link className="sh-open" to={`/scans/${scan.id}`}>
                    Open →
                  </Link>
                </div>
              </div>

              {isOpen && (
                <div className="sh-preview" id={`scan-preview-${scan.id}`}>
                  <div>
                    <span>SCAN ID</span>
                    <strong>{scan.id}</strong>
                  </div>
                  <div>
                    <span>REPOSITORY</span>
                    <strong>{report.repository ?? 'Not recorded'}</strong>
                  </div>
                  <div>
                    <span>ENVIRONMENT</span>
                    <strong>{report.environment || 'Not recorded'}</strong>
                  </div>
                  <div>
                    <span>FILES</span>
                    <strong>
                      {summary.scannedFiles} scanned · {summary.skippedFiles} skipped
                    </strong>
                  </div>
                  {report.error && (
                    <div className="sh-preview-error">
                      <span>SCAN ERROR</span>
                      <strong>{report.error.kind}</strong>
                      <p>{report.error.message}</p>
                    </div>
                  )}
                  <Link className="button button-ghost" to={`/scans/${scan.id}`}>
                    Inspect full report →
                  </Link>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
