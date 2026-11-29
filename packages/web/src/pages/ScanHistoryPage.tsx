import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  HistoryFilters,
  HistoryOverview,
  ScanHistoryHeader,
  ScanList,
} from '../components/scanhistory/index.js';
import {
  availableEnvironments,
  filterScans,
  sortScans,
  type SortMode,
  type StatusFilter,
} from '../components/scanhistory/helpers.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { WORKFLOW_COMMANDS } from '../data.js';
import { ApiError } from '../services/apiClient.js';
import { resolveActiveProject, type ActiveProject } from '../services/activeProject.js';
import { useScans } from '../hooks/useScans.js';
import { AnimatedActionButton } from '../components/ui/AnimatedActionButton.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import '../components/scanhistory/scanhistory.css';

export function ScanHistoryPage() {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const { scans, error, reload } = useScans();

  const [project, setProject] = useState<ActiveProject | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [environment, setEnvironment] = useState('all');
  const [sort, setSort] = useState<SortMode>('recent');

  useEffect(() => {
    let active = true;
    resolveActiveProject()
      .then((loaded) => {
        if (active) setProject(loaded);
      })
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) navigate('/login');
        else if (active) setProject(null);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const environments = useMemo(() => availableEnvironments(scans ?? []), [scans]);

  const filtered = useMemo(() => {
    if (!scans) return [];
    return sortScans(filterScans(scans, { query, status, environment }), sort);
  }, [scans, query, status, environment, sort]);

  const clear = (): void => {
    setQuery('');
    setStatus('all');
    setEnvironment('all');
    setSort('recent');
  };

  const className = `sh-page${reducedMotion ? ' sh-no-motion' : ''}`;
  const header = (
    <ScanHistoryHeader projectName={project?.projectName ?? null} total={scans?.length ?? 0} />
  );

  if (error) {
    return (
      <div className={className}>
        {header}
        <section className="sh-section sh-error">
          <h2>Couldn't load your scan history</h2>
          <p>The API did not respond as expected. Check your connection and try again.</p>
          <button type="button" className="button button-primary" onClick={reload}>
            Retry
          </button>
        </section>
      </div>
    );
  }

  if (scans === null) {
    return (
      <div className={className}>
        {header}
        <div className="sh-skeleton" role="status" aria-label="Loading scan history">
          <HamsterLoader size={7} className="fd-hamster-loader--centered" />
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div className="sh-skeleton-row" key={item} />
          ))}
        </div>
      </div>
    );
  }

  if (scans.length === 0) {
    return (
      <div className={className}>
        {header}
        <section className="sh-section sh-empty">
          <div className="sh-empty-glyph" aria-hidden="true" />
          <h2>No scan reports yet</h2>
          <p>
            Reports appear here when a CLI scan syncs after <code>flagdoctor login</code>, when a
            server scan finishes, or when you import a JSON report. Nothing is seeded — every record
            comes from a real scan.
          </p>
          <div className="sh-empty-actions">
            <AnimatedActionButton
              label="New Scan"
              icon={<span aria-hidden="true">→</span>}
              to="/scans/new"
            />
            <Link className="button button-ghost" to="/repositories">
              View repositories
            </Link>
          </div>
          <div className="sh-empty-code">
            <code>{WORKFLOW_COMMANDS[2]}</code>
            <br />
            <code>{WORKFLOW_COMMANDS[3]}</code>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={className}>
      {header}
      <HistoryOverview scans={scans} />
      <div className="sh-history">
        <HistoryFilters
          query={query}
          status={status}
          environment={environment}
          sort={sort}
          environments={environments}
          matchCount={filtered.length}
          totalCount={scans.length}
          onQuery={setQuery}
          onStatus={setStatus}
          onEnvironment={setEnvironment}
          onSort={setSort}
          onClear={clear}
        />
        {filtered.length === 0 ? (
          <section className="sh-empty">
            <h2>No reports match these filters</h2>
            <p>
              {query.trim()
                ? `Nothing matched “${query.trim()}”`
                : 'No reports matched the selected status or environment.'}{' '}
              Clear the filters to return to all {scans.length} reports.
            </p>
            <div className="sh-empty-actions">
              <button type="button" className="button button-ghost" onClick={clear}>
                Clear all filters
              </button>
            </div>
          </section>
        ) : (
          <ScanList scans={filtered} />
        )}
      </div>
    </div>
  );
}
