import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AddRepositoryDrawer,
  RepositoryDetailsDrawer,
  RepositoryFilters,
  RepositoryHeader,
  RepositoryList,
  RepositoryMetrics,
} from '../components/repositories/index.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { PlusButton } from '../components/ui/PlusButton.js';
import { AnimatedActionButton } from '../components/ui/AnimatedActionButton.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import { ApiError, api, type SummaryDto } from '../services/apiClient.js';
import { resolveActiveProject } from '../services/activeProject.js';
import {
  addLocalCodebase,
  addRemoteCodebases,
  connectProvider,
  loadRemoteRepositories,
  loadRepositoryViews,
  removeCodebase,
  type OAuthProviderName,
  type RemoteProviderRepositories,
} from '../services/repositoryApi.js';
import type { RepositoryView } from '../services/repositoryService.js';
import '../components/repositories/repositories.css';

interface Notice {
  readonly tone: 'success' | 'error';
  readonly message: string;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function RepositorySkeleton() {
  return (
    <div className="repo-skeleton" role="status" aria-label="Loading repositories">
      <HamsterLoader size={7} className="fd-hamster-loader--centered" />
      <div className="repo-skeleton-block">
        <div className="repo-skeleton-line title" />
        <div className="repo-skeleton-metrics">
          {[0, 1, 2, 3].map((item) => (
            <div key={item}>
              <div className="repo-skeleton-line" />
              <div className="repo-skeleton-line title" />
            </div>
          ))}
        </div>
      </div>
      <div className="repo-skeleton-block">
        <div className="repo-skeleton-line" />
        {[0, 1, 2, 3].map((item) => (
          <div className="repo-skeleton-row" key={item} />
        ))}
      </div>
    </div>
  );
}

export function RepositoriesPage() {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [repositories, setRepositories] = useState<RepositoryView[] | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [language, setLanguage] = useState('all');
  const [sort, setSort] = useState('recent');

  const [addOpen, setAddOpen] = useState(false);
  const [groups, setGroups] = useState<RemoteProviderRepositories[] | null>(null);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<RepositoryView | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removalError, setRemovalError] = useState<string | null>(null);

  const onAuthFailure = (): void => {
    navigate('/login');
  };

  const loadSummary = async (): Promise<SummaryDto | null> => {
    const active = await resolveActiveProject();
    if (!active) {
      setProjectName(null);
      return null;
    }
    setProjectName(active.projectName || null);
    return api.summary(active.workspaceId, active.projectId);
  };

  const refresh = (): void => {
    setLoadError(null);
    Promise.all([loadRepositoryViews(), loadSummary()])
      .then(([views, loadedSummary]) => {
        setRepositories(views);
        setSummary(loadedSummary);
      })
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) onAuthFailure();
        else {
          setLoadError(messageOf(caught, 'Could not load repositories.'));
          setRepositories([]);
        }
      });
  };

  useEffect(refresh, []);

  // Back from GitHub/GitLab authorization: reopen the drawer so the new account's repos show.
  const [searchParams, setSearchParams] = useSearchParams();
  const justConnected = searchParams.get('connected');
  useEffect(() => {
    if (!justConnected) return;
    setSearchParams({}, { replace: true });
    openAdd();
  }, [justConnected]);

  useEffect(() => {
    if (!addOpen && !selected) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setAddOpen(false);
      setSelected(null);
      setConfirming(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addOpen, selected]);

  const openAdd = (): void => {
    setNotice(null);
    setAddOpen(true);
    setGroups(null);
    setRemoteError(null);
    loadSummary()
      .then(setSummary)
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) onAuthFailure();
        else setRemoteError(messageOf(caught, 'Could not load connection status.'));
      });
    loadRemoteRepositories()
      .then(setGroups)
      .catch((caught: unknown) => {
        if (caught instanceof ApiError && caught.status === 401) onAuthFailure();
        else {
          setRemoteError(messageOf(caught, 'Could not load connected repositories.'));
          setGroups([]);
        }
      });
  };

  const onAddRemote = (
    chosen: Array<{ id: string; fullName: string; provider: OAuthProviderName }>,
  ): void => {
    setSaving(true);
    setRemoteError(null);
    addRemoteCodebases(chosen)
      .then(() => {
        setAddOpen(false);
        setNotice({
          tone: 'success',
          message: `Added ${chosen.length} ${chosen.length === 1 ? 'repository' : 'repositories'} to this project.`,
        });
        refresh();
      })
      .catch((caught: unknown) =>
        setRemoteError(messageOf(caught, 'Could not add the selected repositories.')),
      )
      .finally(() => setSaving(false));
  };

  const onAddLocal = async (path: string): Promise<void> => {
    await addLocalCodebase(path);
    setAddOpen(false);
    setNotice({ tone: 'success', message: `Registered local directory: ${path}` });
    refresh();
  };

  const onRemove = (): void => {
    if (!selected || selected.origin !== 'registration') return;
    setRemoving(true);
    setRemovalError(null);
    removeCodebase(selected.id)
      .then(() => {
        setSelected(null);
        setConfirming(false);
        setNotice({ tone: 'success', message: `Removed ${selected.name} from this project.` });
        refresh();
      })
      .catch((caught: unknown) =>
        setRemovalError(messageOf(caught, 'Could not remove this codebase.')),
      )
      .finally(() => setRemoving(false));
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

  const clearFilters = (): void => {
    setQuery('');
    setStatus('all');
    setLanguage('all');
    setSort('recent');
  };

  const className = `repo-page${reducedMotion ? ' repo-no-motion' : ''}`;
  const environment = summary?.flagsmith?.environments[0]?.alias ?? null;

  return (
    <div className={className}>
      <RepositoryHeader projectName={projectName} environment={environment} onAdd={openAdd} />

      {notice && (
        <div
          className={`repo-notice${notice.tone === 'error' ? ' repo-notice-error' : ''}`}
          role="status"
        >
          <span>{notice.message}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}

      {loadError && (
        <section className="repo-section repo-error-state">
          <h2>Couldn't load your repositories</h2>
          <p>The API did not respond as expected. Check your connection and try again.</p>
          <button type="button" className="button button-primary" onClick={refresh}>
            Retry
          </button>
        </section>
      )}

      {repositories === null ? (
        <RepositorySkeleton />
      ) : repositories.length === 0 ? (
        <section className="repo-section repo-empty">
          <div className="repo-empty-glyph" aria-hidden="true" />
          <h2>Connect your first codebase</h2>
          <p>
            Add repositories from a connected GitHub or GitLab account, or register a local
            directory the API is allowed to scan. Nothing here is seeded — every entry comes from a
            real connection or report.
          </p>
          <AnimatedActionButton
            label="Add Repository"
            icon={<PlusButton ariaLabel="Add repository" decorative />}
            onClick={openAdd}
          />
        </section>
      ) : (
        <>
          <RepositoryMetrics repositories={repositories} />
          <RepositoryFilters
            query={query}
            status={status}
            language={language}
            sort={sort}
            languages={languages}
            matchCount={filtered.length}
            totalCount={repositories.length}
            onQuery={setQuery}
            onStatus={setStatus}
            onLanguage={setLanguage}
            onSort={setSort}
            onClear={clearFilters}
          />
          {filtered.length === 0 ? (
            <section className="repo-section repo-empty">
              <h2>No repositories match these filters</h2>
              <p>Adjust the search or clear the filters to see all connected codebases.</p>
              <button type="button" className="button button-ghost" onClick={clearFilters}>
                Clear filters
              </button>
            </section>
          ) : (
            <RepositoryList repositories={filtered} onSelect={setSelected} />
          )}
        </>
      )}

      {addOpen && (
        <AddRepositoryDrawer
          summary={summary}
          repositories={repositories ?? []}
          groups={groups}
          loading={groups === null}
          error={remoteError}
          saving={saving}
          onClose={() => setAddOpen(false)}
          onAddRemote={onAddRemote}
          onAddLocal={onAddLocal}
          onConnect={(provider) => connectProvider(provider, '/repositories')}
        />
      )}

      {selected && (
        <RepositoryDetailsDrawer
          repository={selected}
          confirming={confirming}
          removing={removing}
          removalError={removalError}
          onClose={() => {
            setSelected(null);
            setConfirming(false);
            setRemovalError(null);
          }}
          onConfirmChange={setConfirming}
          onRemove={onRemove}
        />
      )}
    </div>
  );
}
