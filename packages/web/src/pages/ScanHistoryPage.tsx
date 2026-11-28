import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '../components/app/ui.js';
import { WORKFLOW_COMMANDS } from '../data.js';
import { useScans } from '../hooks/useScans.js';

function time(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function ScanHistoryPage() {
  const { scans, error, reload } = useScans();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [environment, setEnvironment] = useState('all');

  const environments = useMemo(
    () => Array.from(new Set((scans ?? []).map((scan) => scan.report.environment))).sort(),
    [scans],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (scans ?? []).filter((scan) => {
      if (status !== 'all' && scan.report.status !== status) return false;
      if (environment !== 'all' && scan.report.environment !== environment) return false;
      if (!needle) return true;
      const haystack = [
        scan.report.project?.name ?? '',
        scan.report.environment,
        scan.report.repository ?? '',
        ...scan.report.findings.map(
          (finding) => `${finding.ruleId} ${finding.flagName ?? ''} ${finding.filePath ?? ''}`,
        ),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [scans, query, status, environment]);

  const header = (
    <PageHeader
      eyebrow="WORKSPACE / SCANS"
      title="Scan history"
      description="Every scan synced from the CLI or run from this app, stored with your project."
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
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }

  if (scans === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={6} />
      </>
    );
  }

  if (scans.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No imported scans"
          description="Run a CLI scan and import its JSON report to build a local history. This workspace does not seed sample records."
          actions={
            <Link className="button button-primary" to="/scans/new">
              Configure a scan
            </Link>
          }
        />
        <pre className="app-inline-code">{WORKFLOW_COMMANDS.join('\n')}</pre>
      </>
    );
  }

  const clear = (): void => {
    setQuery('');
    setStatus('all');
    setEnvironment('all');
  };

  return (
    <>
      {header}
      <section className="app-panel">
        <div className="filter-bar">
          <label>
            Search
            <input
              type="search"
              value={query}
              placeholder="Project, file, flag, rule…"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {['completed', 'partial', 'failed'].map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Environment
            <select value={environment} onChange={(event) => setEnvironment(event.target.value)}>
              <option value="all">All environments</option>
              {environments.map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="button button-ghost" onClick={clear}>
            Clear filters
          </button>
        </div>

        <p className="filter-count">
          {filtered.length} of {scans.length} imported reports
        </p>

        {filtered.length === 0 ? (
          <EmptyState
            title="No matching reports"
            description="Try a different search or clear the filters."
            actions={
              <button type="button" className="button button-ghost" onClick={clear}>
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Imported</th>
                  <th>Project</th>
                  <th>Environment</th>
                  <th>Status</th>
                  <th>Findings</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((scan) => (
                  <tr key={scan.id}>
                    <td data-label="IMPORTED">{time(scan.importedAt)}</td>
                    <td data-label="PROJECT">{scan.report.project?.name ?? 'n/a'}</td>
                    <td data-label="ENVIRONMENT">{scan.report.environment}</td>
                    <td data-label="STATUS">
                      <StatusBadge status={scan.report.status} />
                    </td>
                    <td data-label="FINDINGS">{scan.report.summary.total}</td>
                    <td data-label="">
                      <Link to={`/scans/${scan.id}`}>Open →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
