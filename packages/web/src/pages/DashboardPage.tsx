import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CodeBlock,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SeverityBadge,
  StatusBadge,
} from '../components/app/ui.js';
import { WORKFLOW_COMMANDS } from '../data.js';
import { listScans, type StoredScan } from '../services/scanService.js';

function ruleCounts(scans: StoredScan[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const scan of scans) {
    for (const finding of scan.report.findings) {
      counts[finding.ruleId] = (counts[finding.ruleId] ?? 0) + 1;
    }
  }
  return counts;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function DashboardPage() {
  const [scans, setScans] = useState<StoredScan[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      setScans(listScans());
    } catch {
      setError('Scan history could not be read from this browser.');
    }
  }, []);

  const header = (
    <PageHeader
      eyebrow="WORKSPACE / OVERVIEW"
      title="Dashboard"
      description="Review the scan reports you have imported locally. FlagDoctor scans run through the CLI; nothing here is invented."
      actions={
        <Link className="button button-primary" to="/scans/new">
          New Scan <span aria-hidden="true">→</span>
        </Link>
      }
    />
  );

  if (error) {
    return (
      <>
        {header}
        <ErrorState message={error} />
      </>
    );
  }
  if (scans === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={5} />
      </>
    );
  }
  if (scans.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No scan reports yet"
          description="Run a real scan with the CLI, then import its JSON report here to inspect findings. This workspace never fabricates scan data."
          actions={
            <>
              <Link className="button button-primary" to="/scans/new">
                Set up a scan
              </Link>
              <Link className="button button-ghost" to="/scans">
                View scan history
              </Link>
            </>
          }
        />
        <CodeBlock code={WORKFLOW_COMMANDS.join('\n')} label="CLI WORKFLOW" />
      </>
    );
  }

  const latest = scans[0]!;
  const counts = ruleCounts(scans);
  const total = (rule: string): number => counts[rule] ?? 0;

  return (
    <>
      {header}
      <section className="metric-grid" aria-label="Scan summary">
        <div className="metric-card">
          <p>IMPORTED REPORTS</p>
          <strong>{scans.length}</strong>
          <small>Real JSON reports in this browser</small>
        </div>
        <div className="metric-card">
          <p>LATEST STATUS</p>
          <StatusBadge status={latest.report.status} />
          <small>Imported {formatTime(latest.importedAt)}</small>
        </div>
        <div className="metric-card">
          <p>LATEST FINDINGS</p>
          <div className="metric-badges">
            <SeverityBadge severity="error" />
            <span>{latest.report.summary.errors}</span>
            <SeverityBadge severity="warning" />
            <span>{latest.report.summary.warnings}</span>
            <SeverityBadge severity="info" />
            <span>{latest.report.summary.info}</span>
          </div>
        </div>
        <div className="metric-card">
          <p>FILES SCANNED (LATEST)</p>
          <strong>{latest.report.summary.scannedFiles}</strong>
          <small>{latest.report.summary.skippedFiles} skipped</small>
        </div>
      </section>

      <section className="app-panel">
        <div className="panel-head">
          <h2>Recent scans</h2>
          <Link to="/scans" className="panel-link">
            All history →
          </Link>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Imported</th>
                <th>Project / environment</th>
                <th>Status</th>
                <th>Findings</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {scans.slice(0, 8).map((scan) => (
                <tr key={scan.id}>
                  <td data-label="IMPORTED">{formatTime(scan.importedAt)}</td>
                  <td data-label="PROJECT / ENV">
                    {scan.report.project?.name ?? 'n/a'} / {scan.report.environment}
                  </td>
                  <td data-label="STATUS">
                    <StatusBadge status={scan.report.status} />
                  </td>
                  <td data-label="FINDINGS">{scan.report.summary.total}</td>
                  <td data-label="">
                    <Link to={`/scans/${scan.id}`}>Inspect →</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="app-panel">
        <div className="panel-head">
          <h2>Findings breakdown</h2>
          <span className="panel-meta">Across imported reports</span>
        </div>
        <div className="rule-grid">
          {(['FD001', 'FD002', 'FD004', 'FD006', 'FDLLM'] as const).map((rule) => (
            <div className="rule-stat" key={rule}>
              <span>{rule}</span>
              <strong>{total(rule)}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="app-panel">
        <div className="panel-head">
          <h2>Workflow</h2>
          <Link to="/scans/new" className="panel-link">
            Configure a scan →
          </Link>
        </div>
        <div className="workflow-steps">
          <div>
            <span>01</span>
            <strong>Configure</strong>
            <small>Set repository root, project and environment aliases.</small>
          </div>
          <div>
            <span>02</span>
            <strong>Scan locally</strong>
            <small>Run the real CLI against a local source tree.</small>
          </div>
          <div>
            <span>03</span>
            <strong>Import</strong>
            <small>Bring the JSON report into this workspace to investigate.</small>
          </div>
        </div>
        <CodeBlock code={WORKFLOW_COMMANDS.join('\n')} label="CLI WORKFLOW" />
      </section>
    </>
  );
}
