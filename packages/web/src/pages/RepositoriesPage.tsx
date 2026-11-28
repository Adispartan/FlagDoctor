import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CodeBlock,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '../components/app/ui.js';
import { WORKFLOW_COMMANDS } from '../data.js';
import {
  addRepository,
  listRepositories,
  removeRepository,
  type RepositoryView,
} from '../services/repositoryService.js';

function time(iso: string | null): string {
  if (!iso) return 'Never scanned';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function RepositoriesPage() {
  const [repositories, setRepositories] = useState<RepositoryView[] | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [language, setLanguage] = useState('all');
  const [sort, setSort] = useState('recent');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState({ name: '', path: '', environment: 'development' });
  const [formError, setFormError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RepositoryView | null>(null);
  const [confirming, setConfirming] = useState(false);

  const refresh = (): void => setRepositories(listRepositories());
  useEffect(refresh, []);

  const languages = useMemo(
    () => Array.from(new Set((repositories ?? []).flatMap((repo) => repo.languages))).sort(),
    [repositories],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = (repositories ?? []).filter((repo) => {
      if (status !== 'all' && (repo.latestStatus ?? 'none') !== status) return false;
      if (language !== 'all' && !repo.languages.includes(language)) return false;
      return (
        !needle ||
        repo.name.toLowerCase().includes(needle) ||
        repo.path.toLowerCase().includes(needle)
      );
    });
    return rows.sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : (b.lastScanAt ?? b.createdAt).localeCompare(a.lastScanAt ?? a.createdAt),
    );
  }, [repositories, query, status, language, sort]);

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const result = addRepository(form);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setForm({ name: '', path: '', environment: 'development' });
    setFormError(null);
    setDrawerOpen(false);
    refresh();
  };

  const onRemove = (): void => {
    if (!selected || selected.origin !== 'registration') return;
    removeRepository(selected.id);
    setSelected(null);
    setConfirming(false);
    refresh();
  };

  const header = (
    <PageHeader
      eyebrow="WORKSPACE / REPOSITORIES"
      title="Repositories"
      description="Manage the codebases connected to your FlagDoctor workspace."
      actions={
        <button type="button" className="button button-primary" onClick={() => setDrawerOpen(true)}>
          Add Repository <span aria-hidden="true">+</span>
        </button>
      }
    />
  );

  if (repositories === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={5} />
      </>
    );
  }

  return (
    <>
      {header}
      <section className="metric-grid" aria-label="Repository summary">
        <div className="metric-card">
          <p>REPOSITORIES</p>
          <strong>{repositories.length}</strong>
          <small>Registered locally or seen in reports</small>
        </div>
        <div className="metric-card">
          <p>WITH SCAN ACTIVITY</p>
          <strong>{repositories.filter((repo) => repo.lastScanAt).length}</strong>
          <small>From imported reports</small>
        </div>
        <div className="metric-card">
          <p>WITH FINDINGS</p>
          <strong>{repositories.filter((repo) => repo.findings > 0).length}</strong>
          <small>Derived from report totals</small>
        </div>
        <div className="metric-card">
          <p>NEEDS ATTENTION</p>
          <strong>
            {
              repositories.filter((repo) => repo.latestStatus !== 'completed' && repo.lastScanAt)
                .length
            }
          </strong>
          <small>Partial or failed latest scan</small>
        </div>
      </section>

      <section className="app-panel">
        <div className="filter-bar">
          <label>
            Search
            <input
              type="search"
              value={query}
              placeholder="Name or path"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All statuses</option>
              {['completed', 'partial', 'failed', 'none'].map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="all">All languages</option>
              {languages.map((value) => (
                <option value={value} key={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="recent">Recently scanned</option>
              <option value="name">Alphabetical</option>
            </select>
          </label>
        </div>

        {repositories.length === 0 ? (
          <EmptyState
            title="Your codebases belong here."
            description="Add a repository to start discovering and diagnosing your Flagsmith references. Registrations are local metadata; the browser does not gain filesystem access."
            actions={
              <button
                type="button"
                className="button button-primary"
                onClick={() => setDrawerOpen(true)}
              >
                Add Repository
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching repositories"
            description="Try different filters or clear the search."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Repository</th>
                  <th>Source</th>
                  <th>Languages</th>
                  <th>Last scan</th>
                  <th>Status</th>
                  <th>Findings</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((repo) => (
                  <tr key={repo.id}>
                    <td data-label="REPOSITORY">
                      <button
                        type="button"
                        className="table-link"
                        onClick={() => setSelected(repo)}
                      >
                        {repo.name}
                      </button>
                    </td>
                    <td data-label="SOURCE">{repo.path}</td>
                    <td data-label="LANGUAGES">{repo.languages.join(', ') || 'n/a'}</td>
                    <td data-label="LAST SCAN">{time(repo.lastScanAt)}</td>
                    <td data-label="STATUS">
                      {repo.latestStatus ? (
                        <StatusBadge status={repo.latestStatus} />
                      ) : (
                        <span className="panel-meta">NOT SCANNED</span>
                      )}
                    </td>
                    <td data-label="FINDINGS">{repo.findings}</td>
                    <td data-label="">
                      <Link to="/scans/new">New scan →</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="app-panel">
        <div className="panel-head">
          <h2>Local CLI workflow</h2>
          <span className="panel-meta">Repository metadata only</span>
        </div>
        <p className="panel-copy">
          Repository registrations store a name, path and default environment in this browser. They
          do not read, clone or modify source files. Run the real CLI from the repository root to
          produce scan reports, then import them.
        </p>
        <CodeBlock code={WORKFLOW_COMMANDS.slice(0, 2).join('\n')} label="CLI" />
      </section>

      {drawerOpen && (
        <div className="modal-backdrop" onClick={() => setDrawerOpen(false)} role="presentation">
          <form
            className="side-drawer"
            onSubmit={onSubmit}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="panel-head">
              <h2>Add Repository</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <label>
              Repository name
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <label>
              Source directory
              <input
                value={form.path}
                placeholder="C:/repos/my-app"
                onChange={(event) => setForm({ ...form, path: event.target.value })}
              />
              <small>Text metadata only — the browser cannot access this path.</small>
            </label>
            <label>
              Default environment
              <input
                value={form.environment}
                onChange={(event) => setForm({ ...form, environment: event.target.value })}
              />
            </label>
            {formError && (
              <p className="field-error" role="alert">
                {formError}
              </p>
            )}
            <button type="submit" className="button button-primary">
              Save registration
            </button>
          </form>
        </div>
      )}

      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setSelected(null);
            setConfirming(false);
          }}
          role="presentation"
        >
          <aside className="side-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="panel-head">
              <h2>{selected.name}</h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => {
                  setSelected(null);
                  setConfirming(false);
                }}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="detail-line">
              <span>SOURCE</span>
              <strong>{selected.path}</strong>
            </div>
            <div className="detail-line">
              <span>DEFAULT ENV</span>
              <strong>{selected.environment}</strong>
            </div>
            <div className="detail-line">
              <span>ORIGIN</span>
              <strong>{selected.origin.toUpperCase()}</strong>
            </div>
            <div className="detail-line">
              <span>FINDINGS</span>
              <strong>{selected.findings}</strong>
            </div>
            <div className="drawer-actions">
              <Link className="button button-ghost" to="/scans">
                Scan history
              </Link>
              <Link
                className="button button-ghost"
                to={`/flag-radar?repo=${encodeURIComponent(selected.name)}`}
              >
                FlagRadar
              </Link>
              {selected.scanId && (
                <Link className="button button-primary" to={`/scans/${selected.scanId}`}>
                  Latest results
                </Link>
              )}
            </div>
            {selected.origin === 'registration' && (
              <div className="destructive-zone">
                {confirming ? (
                  <>
                    <p>Remove this local registration? Source files are never touched.</p>
                    <button type="button" className="button button-ghost" onClick={onRemove}>
                      Confirm removal
                    </button>
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => setConfirming(false)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => setConfirming(true)}
                  >
                    Remove registration
                  </button>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
