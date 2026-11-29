import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { HamsterLoader } from '../ui/HamsterLoader.js';
import type { SummaryDto } from '../../services/apiClient.js';
import type {
  RemoteProviderRepositories,
  OAuthProviderName,
} from '../../services/repositoryApi.js';
import type { RepositoryView } from '../../services/repositoryService.js';
import { isAlreadyAdded, splitFullName } from './helpers.js';
import { ProviderMark } from './RepositoryBits.js';

interface AddRepositoryDrawerProps {
  readonly summary: SummaryDto | null;
  readonly repositories: readonly RepositoryView[];
  readonly groups: RemoteProviderRepositories[] | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onAddRemote: (
    repositories: Array<{ id: string; fullName: string; provider: OAuthProviderName }>,
  ) => void;
  readonly onAddLocal: (path: string) => Promise<void>;
}

const PROVIDERS: readonly OAuthProviderName[] = ['github', 'gitlab'];

export function AddRepositoryDrawer({
  summary,
  repositories,
  groups,
  loading,
  error,
  saving,
  onClose,
  onAddRemote,
  onAddLocal,
}: AddRepositoryDrawerProps) {
  const [tab, setTab] = useState<'remote' | 'local'>('remote');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [localPath, setLocalPath] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSaving, setLocalSaving] = useState(false);

  const groupFor = (provider: OAuthProviderName): RemoteProviderRepositories | undefined =>
    groups?.find((group) => group.provider === provider);

  const accountFor = (provider: OAuthProviderName): string | null =>
    summary?.oauth.find((connection) => connection.provider === provider && !connection.revoked)
      ?.providerAccountId ?? null;

  const toggle = (key: string): void => {
    setSelected((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const addSelected = (): void => {
    const chosen = PROVIDERS.flatMap((provider) =>
      (groupFor(provider)?.repositories ?? [])
        .filter((repository) => selected.includes(`${provider}:${repository.id}`))
        .map((repository) => ({ ...repository, provider })),
    );
    if (chosen.length > 0) onAddRemote(chosen);
  };

  const submitLocal = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const value = localPath.trim();
    if (!value) {
      setLocalError('Enter a relative directory path.');
      return;
    }
    setLocalError(null);
    setLocalSaving(true);
    try {
      await onAddLocal(value);
    } catch (caught) {
      setLocalError(
        caught instanceof Error ? caught.message : 'Could not add the local directory.',
      );
    } finally {
      setLocalSaving(false);
    }
  };

  const needle = query.trim().toLowerCase();

  return (
    <div className="repo-overlay" onClick={onClose} role="presentation">
      <aside className="repo-drawer repo-drawer-wide" onClick={(event) => event.stopPropagation()}>
        <div className="repo-drawer-head">
          <div className="repo-drawer-title">
            <p>CONNECT A CODEBASE</p>
            <h2>Add Repository</h2>
          </div>
          <button
            type="button"
            className="repo-close"
            onClick={onClose}
            aria-label="Close add repository"
          >
            ×
          </button>
        </div>

        <p className="repo-drawer-intro">
          Choose an account to browse its repositories, or register a directory the API can scan.
        </p>

        <div className="repo-tabs" role="tablist" aria-label="Connection method">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'remote'}
            className={tab === 'remote' ? 'repo-tab repo-tab-active' : 'repo-tab'}
            onClick={() => setTab('remote')}
          >
            Connected accounts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'local'}
            className={tab === 'local' ? 'repo-tab repo-tab-active' : 'repo-tab'}
            onClick={() => setTab('local')}
          >
            Local directory
          </button>
        </div>

        {tab === 'remote' ? (
          <div className="repo-drawer-body">
            <label className="repo-search repo-search-drawer">
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="m13 13 4 4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
              <input
                type="search"
                value={query}
                placeholder="Search owner or repository…"
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search provider repositories"
              />
            </label>

            {error && (
              <p className="repo-inline-error" role="alert">
                {error}
              </p>
            )}

            {PROVIDERS.map((provider) => {
              const group = groupFor(provider);
              const account = accountFor(provider);
              const configured = summary?.oauthConfigured[provider] ?? false;
              const label = provider === 'github' ? 'GitHub' : 'GitLab';
              const rows = (group?.repositories ?? []).filter((repository) =>
                repository.fullName.toLowerCase().includes(needle),
              );
              return (
                <section className="repo-provider-section" key={provider}>
                  <div className="repo-provider-head">
                    <ProviderMark provider={provider} />
                    <div>
                      <strong>{label}</strong>
                      <small>{account ? `Connected as ${account}` : 'No account connected'}</small>
                    </div>
                    {group && (
                      <span className="repo-provider-count">{group.repositories.length} repos</span>
                    )}
                  </div>

                  {loading ? (
                    <div
                      className="repo-provider-loading"
                      aria-label={`Loading ${label} repositories`}
                    >
                      <HamsterLoader size={4} className="fd-hamster-loader--centered" />
                      <span />
                      <span />
                      <span />
                    </div>
                  ) : group?.error ? (
                    <p className="repo-inline-error" role="alert">
                      {group.error}
                    </p>
                  ) : !group ? (
                    <div className="repo-provider-empty">
                      <p>
                        Connect {label} to browse its repositories and scan them from this page.
                      </p>
                      {configured ? (
                        <Link
                          className="button button-ghost"
                          to="/onboarding/project"
                          onClick={onClose}
                        >
                          Connect {label} →
                        </Link>
                      ) : (
                        <button type="button" className="button button-ghost" disabled>
                          {label} OAuth is not configured
                        </button>
                      )}
                    </div>
                  ) : rows.length === 0 ? (
                    <p className="repo-provider-hint">
                      {group.repositories.length === 0
                        ? 'No repositories were returned by this account.'
                        : 'No repositories match your search.'}
                    </p>
                  ) : (
                    <div className="repo-options">
                      {rows.map((repository) => {
                        const key = `${provider}:${repository.id}`;
                        const added = repositories.some((item) =>
                          isAlreadyAdded(item, provider, repository.fullName),
                        );
                        const { owner, name } = splitFullName(repository.fullName);
                        return (
                          <label
                            className={added ? 'repo-option repo-option-added' : 'repo-option'}
                            key={key}
                          >
                            <input
                              type="checkbox"
                              checked={selected.includes(key)}
                              disabled={added}
                              onChange={() => toggle(key)}
                            />
                            <span className="repo-option-text">
                              <strong>{name}</strong>
                              <small>{owner}</small>
                            </span>
                            {added && <span className="repo-added-tag">ADDED</span>}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}

            <div className="repo-drawer-footer">
              <div>
                <strong>{selected.length} selected</strong>
                <button
                  type="button"
                  className="repo-clear"
                  onClick={() => setSelected([])}
                  disabled={selected.length === 0}
                >
                  Clear selection
                </button>
              </div>
              <button
                type="button"
                className="button button-primary"
                disabled={saving || selected.length === 0}
                onClick={addSelected}
              >
                {saving ? 'Adding…' : `Add selected (${selected.length})`}
              </button>
            </div>
            <p className="repo-drawer-hint">
              Selected repositories are saved with an explicit provider. Scans clone them with the
              stored OAuth token; the token never reaches the browser.
            </p>
          </div>
        ) : (
          <form className="repo-local-form" onSubmit={(event) => void submitLocal(event)}>
            <div className="repo-local-field">
              <label htmlFor="local-path">Directory path</label>
              <input
                id="local-path"
                value={localPath}
                placeholder="repos/my-app"
                onChange={(event) => setLocalPath(event.target.value)}
                aria-invalid={Boolean(localError)}
              />
              <small>
                Relative to the API scan root (FLAGDOCTOR_SCAN_ROOT). Absolute paths are rejected.
              </small>
            </div>
            <div className="repo-local-example">
              <span>EXAMPLE</span>
              <code>repos/payments-service</code>
            </div>
            {localError && (
              <p className="repo-inline-error" role="alert">
                {localError}
              </p>
            )}
            <button type="submit" className="button button-primary" disabled={localSaving}>
              {localSaving ? 'Adding…' : 'Add Local Directory'}
            </button>
            <p className="repo-drawer-hint">
              After adding, open the codebase from the list and start a scan. Every scan, graph and
              analyze run from <code>flagdoctor login</code> syncs to this project automatically.
            </p>
          </form>
        )}
      </aside>
    </div>
  );
}
