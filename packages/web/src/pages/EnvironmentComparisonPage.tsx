import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '../components/app/ui.js';
import { useScans } from '../hooks/useScans.js';
import {
  availableEnvironments,
  compareEnvironments,
  type ComparisonRow,
  type ComparisonState,
} from '../services/comparisonService.js';

const stateLabels: Record<ComparisonState, string> = {
  same: 'Same finding state',
  added: 'Present only in first',
  missing: 'Present only in second',
  changed: 'Rule/severity changed',
  archived: 'Archived flag',
  unavailable: 'Unavailable',
};

export function EnvironmentComparisonPage() {
  const { scans, error, reload } = useScans();
  const environments = useMemo(() => (scans ? availableEnvironments(scans) : null), [scans]);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [compared, setCompared] = useState<{ first: string; second: string } | null>(null);
  const [filter, setFilter] = useState<'all' | ComparisonState>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ComparisonRow | null>(null);

  useEffect(() => {
    if (!environments) return;
    setFirst(environments[0] ?? '');
    setSecond(environments[1] ?? environments[0] ?? '');
  }, [environments]);

  const result = useMemo(() => {
    if (!compared || !scans) return null;
    return compareEnvironments(scans, compared.first, compared.second);
  }, [compared, scans]);

  const rows = useMemo(() => {
    if (!result) return [];
    const needle = query.trim().toLowerCase();
    return result.rows.filter((row) => {
      if (filter !== 'all' && row.state !== filter) return false;
      return !needle || row.flagName.toLowerCase().includes(needle);
    });
  }, [result, filter, query]);

  const header = (
    <PageHeader
      eyebrow="INTELLIGENCE / ENVIRONMENTS"
      title="Environment Comparison"
      description="Compare feature flags and configuration across your Flagsmith environments. Read-only inspection only."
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

  if (environments === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={4} />
      </>
    );
  }

  if (environments.length < 2) {
    return (
      <>
        {header}
        <EmptyState
          title="At least two environments are needed"
          description="Sync scan reports from two Flagsmith environments (flagdoctor scan --env …) to enable comparison."
          actions={
            <Link className="button button-primary" to="/scans/new">
              Import a report
            </Link>
          }
        />
      </>
    );
  }

  return (
    <>
      {header}
      <section className="app-panel">
        <div className="panel-head">
          <h2>Select environments</h2>
          <span className="panel-meta">From imported reports</span>
        </div>
        <div className="compare-selectors">
          <label>
            First environment
            <select value={first} onChange={(event) => setFirst(event.target.value)}>
              {environments.map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <span className="compare-arrow" aria-hidden="true">
            ↔
          </span>
          <label>
            Second environment
            <select value={second} onChange={(event) => setSecond(event.target.value)}>
              {environments.map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="button button-primary"
            onClick={() => {
              setCompared({ first, second });
              setSelected(null);
            }}
            disabled={!first || !second}
          >
            Compare
          </button>
        </div>
      </section>

      {!compared ? (
        <EmptyState
          title="Choose two environments"
          description="Select a pair and run the read-only comparison. Nothing is written to Flagsmith."
        />
      ) : (
        <>
          <section className="metric-grid" aria-label="Comparison summary">
            {(['same', 'added', 'missing', 'changed', 'archived'] as const).map((state) => (
              <div className="metric-card" key={state}>
                <p>{stateLabels[state].toUpperCase()}</p>
                <strong>{result?.summary[state] ?? 0}</strong>
              </div>
            ))}
          </section>

          <div className="result-warning" role="note">
            {result?.note}
          </div>

          <section className="app-panel">
            <div className="filter-bar">
              <label>
                Search
                <input
                  type="search"
                  value={query}
                  placeholder="Flag name"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label>
                Difference
                <select
                  value={filter}
                  onChange={(event) => setFilter(event.target.value as 'all' | ComparisonState)}
                >
                  <option value="all">All differences</option>
                  {(Object.keys(stateLabels) as ComparisonState[]).map((value) => (
                    <option value={value} key={value}>
                      {stateLabels[value]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {rows.length === 0 ? (
              <EmptyState
                title="No flags to compare"
                description="No finding data matches the selected environments and filters."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Feature flag</th>
                      <th>{compared.first}</th>
                      <th>{compared.second}</th>
                      <th>Comparison</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.flagName}>
                        <td data-label="FLAG">{row.flagName}</td>
                        <td data-label={compared.first.toUpperCase()}>
                          {row.first} {row.firstRule ?? ''}
                        </td>
                        <td data-label={compared.second.toUpperCase()}>
                          {row.second} {row.secondRule ?? ''}
                        </td>
                        <td data-label="COMPARISON">
                          <span className={`compare-state compare-${row.state}`}>
                            {stateLabels[row.state]}
                          </span>
                        </td>
                        <td data-label="">
                          <button
                            type="button"
                            className="table-link"
                            onClick={() => setSelected(row)}
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)} role="presentation">
          <aside className="side-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="panel-head">
              <h2>{selected.flagName}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSelected(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="detail-line">
              <span>COMPARISON</span>
              <strong>{stateLabels[selected.state]}</strong>
            </div>
            <div className="detail-line">
              <span>{compared?.first.toUpperCase()}</span>
              <strong>
                {selected.first} · {selected.firstRule ?? 'n/a'} · {selected.firstSeverity ?? 'n/a'}
              </strong>
            </div>
            <div className="detail-line">
              <span>{compared?.second.toUpperCase()}</span>
              <strong>
                {selected.second} · {selected.secondRule ?? 'n/a'} ·{' '}
                {selected.secondSeverity ?? 'n/a'}
              </strong>
            </div>
            <p className="panel-copy">{result?.note}</p>
            <StatusBadge status="completed" />
          </aside>
        </div>
      )}
    </>
  );
}
