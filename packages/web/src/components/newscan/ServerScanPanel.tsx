import { Link } from 'react-router-dom';
import { HamsterLoader } from '../ui/HamsterLoader.js';
import type { SummaryDto } from '../../services/apiClient.js';
import type { RepositoryView } from '../../services/repositoryService.js';

interface ServerScanPanelProps {
  readonly summary: SummaryDto | null;
  readonly projectName: string | null;
  readonly views: readonly RepositoryView[];
  readonly loading: boolean;
  readonly environment: string;
  readonly codebaseId: string;
  readonly query: string;
  readonly running: boolean;
  readonly error: string | null;
  readonly onEnvironment: (value: string) => void;
  readonly onCodebase: (id: string) => void;
  readonly onQuery: (value: string) => void;
  readonly onStart: () => void;
}

function providerLabel(provider: string): string {
  if (provider === 'github') return 'GitHub';
  if (provider === 'gitlab') return 'GitLab';
  if (provider === 'local') return 'Local directory';
  return provider;
}

export function ServerScanPanel({
  summary,
  projectName,
  views,
  loading,
  environment,
  codebaseId,
  query,
  running,
  error,
  onEnvironment,
  onCodebase,
  onQuery,
  onStart,
}: ServerScanPanelProps) {
  const codebases = summary?.codebases ?? [];
  const environments = summary?.flagsmith?.environments ?? [];
  const selected = codebases.find((item) => item.id === codebaseId) ?? codebases[0] ?? null;
  const mapping = environments.find((item) => item.alias === environment);
  const needle = query.trim().toLowerCase();
  const visible = codebases.filter(
    (item) =>
      !needle ||
      item.displayName.toLowerCase().includes(needle) ||
      item.provider.toLowerCase().includes(needle),
  );
  const ready = Boolean(summary?.flagsmith && environments.length > 0 && selected);

  return (
    <section className="ns-section ns-section-primary" aria-label="Server-side scan">
      <div className="ns-section-head">
        <div>
          <p className="ns-kicker">PRIMARY WORKFLOW</p>
          <h2>Run a scan on the server</h2>
        </div>
        <span className="ns-section-note">Saved codebase + explicit environment</span>
      </div>

      {loading ? (
        <div className="ns-panel-loading" role="status" aria-label="Loading scan options">
          <HamsterLoader size={5} className="fd-hamster-loader--centered" />
          <span />
          <span />
          <span />
        </div>
      ) : !summary?.flagsmith ? (
        <div className="ns-state">
          <h3>Connect Flagsmith first</h3>
          <p>
            A server scan needs a validated Flagsmith connection with explicit environment aliases.
            No token is requested in the browser.
          </p>
          <Link className="button button-ghost" to="/onboarding/project">
            Configure the project →
          </Link>
        </div>
      ) : environments.length === 0 ? (
        <div className="ns-state">
          <h3>No environment mapping yet</h3>
          <p>
            Map at least one environment alias to a Flagsmith environment before starting a scan.
            Environments are never inferred from branch names.
          </p>
          <Link className="button button-ghost" to="/onboarding/project">
            Add an environment mapping →
          </Link>
        </div>
      ) : codebases.length === 0 ? (
        <div className="ns-state">
          <h3>No codebase connected</h3>
          <p>
            Connect a GitHub or GitLab repository, or register a local directory, to give this scan
            a source tree.
          </p>
          <Link className="button button-ghost" to="/repositories">
            Open Repositories →
          </Link>
        </div>
      ) : (
        <div className="ns-scan-flow">
          <div className="ns-step-grid">
            <div className="ns-step">
              <div className="ns-step-label">
                <span>01</span> CODEBASE
              </div>
              <label className="ns-search">
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <circle
                    cx="9"
                    cy="9"
                    r="5.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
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
                  placeholder="Filter saved codebases…"
                  onChange={(event) => onQuery(event.target.value)}
                  aria-label="Filter saved codebases"
                />
              </label>
              <div className="ns-codebase-list" role="radiogroup" aria-label="Codebase">
                {visible.length === 0 ? (
                  <p className="ns-hint">No saved codebase matches that search.</p>
                ) : (
                  visible.map((codebase) => {
                    const checked = (selected?.id ?? codebases[0]?.id) === codebase.id;
                    const view = views.find((item) => item.id === codebase.id);
                    return (
                      <label
                        className={checked ? 'ns-codebase ns-codebase-selected' : 'ns-codebase'}
                        key={codebase.id}
                      >
                        <input
                          type="radio"
                          name="server-codebase"
                          value={codebase.id}
                          checked={checked}
                          onChange={() => onCodebase(codebase.id)}
                        />
                        <span className={`ns-provider ns-provider-${codebase.provider}`}>
                          {providerLabel(codebase.provider).slice(0, 2).toUpperCase()}
                        </span>
                        <span className="ns-codebase-text">
                          <strong>{codebase.displayName}</strong>
                          <small>
                            {providerLabel(codebase.provider)}
                            {view?.languages.length ? ` · ${view.languages.join(', ')}` : ''}
                          </small>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="ns-step">
              <div className="ns-step-label">
                <span>02</span> ENVIRONMENT
              </div>
              <label className="ns-field">
                <span>Environment alias</span>
                <select value={environment} onChange={(event) => onEnvironment(event.target.value)}>
                  {environments.map((item) => (
                    <option value={item.alias} key={item.alias}>
                      {item.alias}
                    </option>
                  ))}
                </select>
              </label>
              <div className="ns-env-target">
                <span>FLAGSMITH TARGET</span>
                <strong>{mapping?.flagsmithEnvironment ?? 'No mapping selected'}</strong>
              </div>
              <p className="ns-hint">
                The alias is what you type in the CLI. The target is the environment the scan reads.
              </p>
            </div>
          </div>

          <div className="ns-review">
            <div>
              <span>PROJECT</span>
              <strong>{projectName ?? 'Active project'}</strong>
            </div>
            <div>
              <span>REPOSITORY</span>
              <strong>{selected?.displayName ?? 'None selected'}</strong>
            </div>
            <div>
              <span>ENVIRONMENT</span>
              <strong>
                {environment || '—'}
                {mapping ? ` → ${mapping.flagsmithEnvironment}` : ''}
              </strong>
            </div>
            <div>
              <span>EXECUTION</span>
              <strong>Server-side · remote repos cloned with stored credentials</strong>
            </div>
          </div>

          {error && (
            <p className="ns-error" role="alert">
              {error}
            </p>
          )}
          <div className="ns-start-row">
            <button
              type="button"
              className="button button-primary ns-start-button"
              disabled={!ready || running}
              onClick={onStart}
            >
              {running ? 'Starting scan…' : 'Start Scan'}
            </button>
            <span className="ns-hint">
              The report opens as soon as the API confirms the scan was stored.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
