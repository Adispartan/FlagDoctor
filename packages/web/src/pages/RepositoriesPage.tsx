import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CodeBlock,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  StatusBadge,
} from '../components/app/ui.js';
import { WORKFLOW_COMMANDS } from '../data.js';
import { ApiError } from '../services/apiClient.js';
import {
  addLocalCodebase,
  addRemoteCodebases,
  loadRemoteRepositories,
  loadRepositoryViews,
  removeCodebase,
  type RemoteProviderRepositories,
} from '../services/repositoryApi.js';
import type { RepositoryView } from '../services/repositoryService.js';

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
  const navigate = useNavigate();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState({ path: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RepositoryView | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [tab, setTab] = useState<'remote' | 'local'>('remote');
  const [remoteGroups, setRemoteGroups] = useState<RemoteProviderRepositories[] | null>(null);
  const [remoteQuery, setRemoteQuery] = useState('');
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = (): void => {
    setLoadError(null);
    loadRepositoryViews()
      .then(setRepositories)
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) navigate('/login');
        else
          setLoadError(caught instanceof Error ? caught.message : 'Could not load repositories.');
        setRepositories([]);
      });
  };
  useEffect(refresh, []);

  const openDrawer = (): void => {
    setDrawerOpen(true);
    setTab('remote');
    setRemoteGroups(null);
    setRemoteQuery('');
    setSelectedRepos([]);
    setRemoteError(null);
    setFormError(null);
    loadRemoteRepositories()
      .then(setRemoteGroups)
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) navigate('/login');
        else
          setRemoteError(
            caught instanceof Error ? caught.message : 'Could not load connected repositories.',
          );
        setRemoteGroups([]);
      });
  };

  const toggleRepo = (key: string): void => {
    setSelectedRepos((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const onAddRemote = (): void => {
    const chosen = (remoteGroups ?? []).flatMap((group) =>
      group.repositories
        .filter((repository) => selectedRepos.includes(`${group.provider}:${repository.id}`))
        .map((repository) => ({ ...repository, provider: group.provider })),
    );
    if (chosen.length === 0) return;
    setSaving(true);
    setRemoteError(null);
    addRemoteCodebases(chosen)
      .then(() => {
        setDrawerOpen(false);
        refresh();
      })
      .catch((caught: unknown) =>
        setRemoteError(
          caught instanceof Error ? caught.message : 'Could not add the selected repositories.',
        ),
      )
      .finally(() => setSaving(false));
  };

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
    addLocalCodebase(form.path)
      .then(() => {
        setForm({ path: '' });
        setFormError(null);
        setDrawerOpen(false);
        refresh();
      })
      .catch((caught: unknown) =>
        setFormError(caught instanceof Error ? caught.message : 'Could not save the codebase.'),
      );
  };

  const onRemove = (): void => {
    if (!selected || selected.origin !== 'registration') return;
    removeCodebase(selected.id)
      .then(() => {
        setSelected(null);
        setConfirming(false);
        refresh();
      })
      .catch((caught: unknown) =>
        setLoadError(caught instanceof Error ? caught.message : 'Could not remove the codebase.'),
      );
  };

  const header = (
    <PageHeader
      eyebrow="WORKSPACE / REPOSITORIES"
      title="Repositories"
      description="Codebases saved on your project (onboarding, flagdoctor init, or added here), with their scan activity."
      actions={
        <button type="button" className="button button-primary" onClick={openDrawer}>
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
      {loadError && <ErrorState message={loadError} onRetry={refresh} />}
      <section className="metric-grid" aria-label="Repository summary">
        <div className="metric-card">
          <p>REPOSITORIES</p>
          <strong>{repositories.length}</strong>
          <small>Saved on the project or seen in reports</small>
        </div>
        <div className="metric-card">
          <p>WITH SCAN ACTIVITY</p>
          <strong>{repositories.filter((repo) => repo.lastScanAt).length}</strong>
          <small>From synced reports</small>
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
            description="Add repositories from a connected GitHub/GitLab account, or a local directory for the server to scan."
            actions={
              <button type="button" className="button button-primary" onClick={openDrawer}>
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
          <span className="panel-meta">Synced with the API</span>
        </div>
        <p className="panel-copy">
          Codebases are stored with your project. After <code>flagdoctor login</code>, every scan,
          graph and analyze run from your terminal is uploaded and appears here automatically.
        </p>
        <CodeBlock code={WORKFLOW_COMMANDS.slice(0, 2).join('\n')} label="CLI" />
      </section>

      {drawerOpen && (
        <div className="modal-backdrop" onClick={() => setDrawerOpen(false)} role="presentation">
          <aside className="side-drawer" onClick={(event) => event.stopPropagation()}>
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

            <div className="drawer-actions">
              <button
                type="button"
                className={tab === 'remote' ? 'button button-primary' : 'button button-ghost'}
                onClick={() => setTab('remote')}
              >
                Connected accounts
              </button>
              <button
                type="button"
                className={tab === 'local' ? 'button button-primary' : 'button button-ghost'}
                onClick={() => setTab('local')}
              >
                Local directory
              </button>
            </div>

            {remoteError && <ErrorState message={remoteError} />}

            {tab === 'remote' ? (
              remoteGroups === null ? (
                <LoadingSkeleton rows={3} />
              ) : remoteGroups.length === 0 ? (
                <EmptyState
                  title="No connected code hosting account"
                  description="Connect GitHub or GitLab in project onboarding, then come back to pick repositories."
                  actions={
                    <Link
                      className="button button-ghost"
                      to="/onboarding/project"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Connect an account
                    </Link>
                  }
                />
              ) : (
                <>
                  <label>
                    Search repositories
                    <input
                      type="search"
                      value={remoteQuery}
                      placeholder="owner/name"
                      onChange={(event) => setRemoteQuery(event.target.value)}
                    />
                  </label>
                  {remoteGroups.map((group) => {
                    const needle = remoteQuery.trim().toLowerCase();
                    const rows = group.repositories.filter((repository) =>
                      repository.fullName.toLowerCase().includes(needle),
                    );
                    return (
                      <section key={group.provider} className="form-step">
                        <div className="panel-head">
                          <h3>{group.provider === 'github' ? 'GitHub' : 'GitLab'}</h3>
                          <span className="panel-meta">{rows.length} REPOS</span>
                        </div>
                        {group.error && <ErrorState message={group.error} />}
                        {rows.length === 0 ? (
                          <p className="form-hint">No matching repositories.</p>
                        ) : (
                          rows.map((repository) => {
                            const key = `${group.provider}:${repository.id}`;
                            const added = (repositories ?? []).some((repo) =>
                              repo.path.includes(repository.fullName),
                            );
                            return (
                              <label className="detail-line" key={key}>
                                <input
                                  type="checkbox"
                                  checked={selectedRepos.includes(key)}
                                  disabled={added}
                                  onChange={() => toggleRepo(key)}
                                />
                                <strong>{repository.fullName}</strong>
                                {added && <span className="panel-meta">ADDED</span>}
                              </label>
                            );
                          })
                        )}
                      </section>
                    );
                  })}
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={saving || selectedRepos.length === 0}
                    onClick={onAddRemote}
                  >
                    {saving ? 'Adding…' : `Add selected (${selectedRepos.length})`}
                  </button>
                  <p className="form-hint">
                    Selected repositories are saved as codebases; scans clone them with the stored
                    OAuth token, which never reaches the browser.
                  </p>
                </>
              )
            ) : (
              <form className="app-form" onSubmit={onSubmit}>
                <label>
                  Source directory
                  <input
                    value={form.path}
                    placeholder="repos/my-app"
                    onChange={(event) => setForm({ path: event.target.value })}
                  />
                  <small>
                    Relative to the directory the API is allowed to scan (FLAGDOCTOR_SCAN_ROOT).
                  </small>
                </label>
                {formError && (
                  <p className="field-error" role="alert">
                    {formError}
                  </p>
                )}
                <button type="submit" className="button button-primary">
                  Save codebase
                </button>
              </form>
            )}
          </aside>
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
              <span>FIRST ENV</span>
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
                    <p>Remove this codebase from the project? Source files are never touched.</p>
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
                    Remove codebase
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
