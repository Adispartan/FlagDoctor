import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import {
  CodeBlock,
  CopyButton,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  SeverityBadge,
  StatusBadge,
} from '../components/app/ui.js';
import { AiAnalysisPanel } from '../components/app/AiAnalysisPanel.js';
import { useScan } from '../hooks/useScans.js';
import { AnimatedActionButton } from '../components/ui/AnimatedActionButton.js';
import { removeScan } from '../services/scanApi.js';

function formatReport(report: ScanReport): string {
  return JSON.stringify(report, null, 2);
}

function locationLabel(finding: Finding): string {
  if (!finding.filePath) return 'No source location';
  return `${finding.filePath}${finding.line ? `:${finding.line}` : ''}${finding.column ? `:${finding.column}` : ''}`;
}

export function ScanResultsPage() {
  const { scanId } = useParams();
  const navigate = useNavigate();
  const { scan, error } = useScan(scanId);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [rule, setRule] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const findings = useMemo(() => {
    if (!scan) return [];
    const needle = query.trim().toLowerCase();
    return scan.report.findings.filter((finding) => {
      if (rule !== 'all' && finding.ruleId !== rule) return false;
      if (severity !== 'all' && finding.severity !== severity) return false;
      if (!needle) return true;
      return `${finding.flagName ?? ''} ${finding.filePath ?? ''} ${finding.message}`
        .toLowerCase()
        .includes(needle);
    });
  }, [scan, rule, severity, query]);

  const selected = findings.find((finding) => finding.id === selectedId) ?? null;

  if (scan === undefined) {
    return <LoadingSkeleton rows={6} />;
  }
  if (error) {
    return (
      <>
        <PageHeader
          eyebrow="WORKSPACE / RESULTS"
          title="Scan unavailable"
          description="The report could not be loaded."
        />
        <ErrorState message={error} />
      </>
    );
  }
  if (!scan) {
    return (
      <>
        <PageHeader
          eyebrow="WORKSPACE / RESULTS"
          title="Scan not found"
          description="This report is not part of the active project's history."
        />
        <EmptyState
          title="No report for this identifier"
          description="The link may be stale, or the scan was deleted."
          actions={
            <AnimatedActionButton label="Back to Scan History" to="/scans" />
          }
        />
      </>
    );
  }

  const report = scan.report;
  const json = formatReport(report);
  const onDelete = async (): Promise<void> => {
    if (!window.confirm('Delete this scan from the project history?')) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await removeScan(scan.id);
      navigate('/scans');
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : 'Could not delete the scan.');
      setDeleting(false);
    }
  };
  const download = (): void => {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `flagdoctor-report-${scan.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE / RESULTS"
        title={report.project?.name ?? 'Scan report'}
        description={`Stored ${new Date(scan.importedAt).toLocaleString()} · environment ${report.environment}`}
        actions={
          <div className="page-actions">
            <CopyButton value={json} label="COPY JSON" />
            <button type="button" className="button button-ghost" onClick={download}>
              Download JSON
            </button>
            <button
              type="button"
              className="button button-ghost"
              disabled={deleting}
              onClick={() => void onDelete()}
            >
              {deleting ? 'Deleting…' : 'Delete scan'}
            </button>
            <Link className="button button-ghost" to="/scans">
              All scans
            </Link>
          </div>
        }
      />
      {deleteError && <p className="field-error">{deleteError}</p>}

      <section className="app-panel scan-context">
        <div>
          <p className="panel-meta">SCAN STATUS</p>
          <StatusBadge status={report.status} />
        </div>
        <div>
          <p className="panel-meta">PROJECT</p>
          <strong>
            {report.project ? `${report.project.name} (#${report.project.id})` : 'n/a'}
          </strong>
        </div>
        <div>
          <p className="panel-meta">SNAPSHOT FETCHED</p>
          <strong>{report.fetchedAt ? new Date(report.fetchedAt).toLocaleString() : 'n/a'}</strong>
        </div>
        <div>
          <p className="panel-meta">SUMMARY</p>
          <strong>
            {report.summary.errors} errors · {report.summary.warnings} warnings ·{' '}
            {report.summary.info} info
          </strong>
        </div>
      </section>

      <AiAnalysisPanel scan={scan} />

      {report.status !== 'completed' && (
        <div className="result-warning" role="status">
          <strong>{report.status.toUpperCase()} SCAN</strong>
          {report.error
            ? ` ${report.error.kind}: ${report.error.message}`
            : ' Source coverage may be incomplete.'}
          Findings shown from a partial scan are provisional.
        </div>
      )}

      <div className="app-two-column results-layout">
        <section className="app-panel">
          <div className="panel-head">
            <h2>Findings</h2>
            <span className="panel-meta">
              {findings.length} of {report.summary.total}
            </span>
          </div>
          <div className="filter-bar compact">
            <label>
              Search
              <input
                type="search"
                value={query}
                placeholder="Flag, file, message…"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label>
              Rule
              <select value={rule} onChange={(event) => setRule(event.target.value)}>
                <option value="all">All rules</option>
                {['FD001', 'FD002', 'FD004', 'FD006', 'FDLLM'].map((value) => (
                  <option value={value} key={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Severity
              <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
                <option value="all">All severities</option>
                {['error', 'warning', 'info'].map((value) => (
                  <option value={value} key={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {findings.length === 0 ? (
            <EmptyState
              title="No findings to display"
              description="No finding matches the current filters, or the report contains no findings."
            />
          ) : (
            <ul className="finding-list">
              {findings.map((finding) => (
                <li key={finding.id}>
                  <button
                    type="button"
                    className={`finding-row ${selectedId === finding.id ? 'finding-selected' : ''}`}
                    onClick={() => setSelectedId(finding.id)}
                    aria-pressed={selectedId === finding.id}
                  >
                    <span className="finding-rule">{finding.ruleId}</span>
                    <SeverityBadge severity={finding.severity} />
                    <span className="finding-main">
                      <strong>{finding.flagName ?? 'Dynamic reference'}</strong>
                      <small>{locationLabel(finding)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="app-panel finding-detail">
          <div className="panel-head">
            <h2>Finding detail</h2>
          </div>
          {selected ? (
            <div className="detail-body">
              <div className="detail-line">
                <span>RULE</span>
                <strong>{selected.ruleId}</strong>
              </div>
              <div className="detail-line">
                <span>SEVERITY / CONFIDENCE</span>
                <span>
                  <SeverityBadge severity={selected.severity} /> {selected.confidence.toUpperCase()}
                </span>
              </div>
              <div className="detail-line">
                <span>FLAG</span>
                <strong>{selected.flagName ?? 'Unresolved'}</strong>
              </div>
              <div className="detail-line">
                <span>LOCATION</span>
                <strong>{locationLabel(selected)}</strong>
              </div>
              <div className="detail-line">
                <span>ORIGIN</span>
                <strong>{selected.origin.toUpperCase()}</strong>
              </div>
              <div className="detail-line">
                <span>ENVIRONMENT</span>
                <strong>{selected.environment}</strong>
              </div>
              <p className="detail-message">{selected.message}</p>
              {selected.suggestion && <p className="detail-suggestion">{selected.suggestion}</p>}
            </div>
          ) : (
            <EmptyState
              title="Select a finding"
              description="Choose a finding to inspect its evidence and source location."
            />
          )}
        </section>
      </div>

      {report.diagnostics.length > 0 && (
        <section className="app-panel">
          <div className="panel-head">
            <h2>Scan diagnostics</h2>
            <span className="panel-meta">{report.diagnostics.length} entries</span>
          </div>
          <ul className="diagnostic-list">
            {report.diagnostics.map((diagnostic, index) => (
              <li key={`${diagnostic.filePath}-${index}`}>
                <code>
                  {diagnostic.filePath}:{diagnostic.line}:{diagnostic.column}
                </code>
                <span>{diagnostic.kind}</span>
                <span>{diagnostic.message}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="app-panel report-json">
        <summary>Raw JSON report (schema v{report.schemaVersion})</summary>
        <CodeBlock code={json} />
      </details>
    </>
  );
}
