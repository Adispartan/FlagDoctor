import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/app/ui.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import { rememberActiveProject } from '../services/activeProject.js';
import { OAUTH_RETURN_KEY } from '../services/repositoryApi.js';
import {
  api,
  ApiError,
  type ProjectDto,
  type SummaryDto,
  type WorkspaceDto,
} from '../services/apiClient.js';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong';
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function UserOnboardingPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const invitation = params.get('invite');
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await api.me();
      setWorkspaces(result.workspaces);
    } catch (caught) {
      if (isUnauthorized(caught)) {
        navigate('/login');
        return;
      }
      setError(messageOf(caught));
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const accept = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!invitation) return;
    try {
      await api.acceptInvitation(invitation, name, password);
      await load();
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const createWorkspace = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    try {
      await api.createWorkspace(workspaceName);
      await load();
      setWorkspaceName('');
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="SETUP / STEP 1 OF 2"
        title="Set up your account"
        description="You're signed in. Continue to project setup, or create another workspace."
      />
      {error && <p className="field-error">{error}</p>}
      {invitation && workspaces !== null && workspaces.length === 0 && (
        <form className="app-panel app-form" onSubmit={(event) => void accept(event)}>
          <fieldset className="form-step">
            <legend>Accept invitation</legend>
            <label htmlFor="onboard-name">Display name</label>
            <input
              id="onboard-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <label htmlFor="onboard-password">Password</label>
            <input
              id="onboard-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <p className="form-hint">At least 8 characters. Passwords are hashed with Argon2id.</p>
            <button className="button button-primary" type="submit">
              Accept invitation
            </button>
          </fieldset>
        </form>
      )}
      {workspaces === null && !error && (
        <>
          <HamsterLoader size={6} className="fd-hamster-loader--centered" />
          <p className="form-hint">Loading your workspace…</p>
        </>
      )}
      {workspaces !== null && (
        <form className="app-panel app-form" onSubmit={(event) => void createWorkspace(event)}>
          <fieldset className="form-step">
            <legend>
              {workspaces.length === 0 ? 'Create a workspace' : 'Create another workspace'}
            </legend>
            <p className="form-hint">A workspace owns projects, members and connections.</p>
            <label htmlFor="workspace-name">Workspace name</label>
            <input
              id="workspace-name"
              value={workspaceName}
              onChange={(event) => setWorkspaceName(event.target.value)}
            />
            <button className="button button-primary" type="submit">
              Create workspace
            </button>
          </fieldset>
        </form>
      )}
      {workspaces !== null && workspaces.length > 0 && (
        <section className="app-panel">
          <h2>Your workspaces</h2>
          <ul>
            {workspaces.map((workspace) => (
              <li key={workspace.id}>
                <Link
                  className="button button-ghost"
                  to={`/onboarding/project?workspaceId=${workspace.id}`}
                >
                  {workspace.name} →
                </Link>
              </li>
            ))}
          </ul>
          <Link
            className="button button-primary"
            to={`/onboarding/project?workspaceId=${workspaces[0]!.id}`}
          >
            Continue to project setup →
          </Link>
        </section>
      )}
    </>
  );
}

interface DiscoveryResult {
  readonly projects: Array<{ id: number; name: string }>;
  readonly environmentsByProject: Record<
    string,
    Array<{ id: number; name: string; apiKey: string }>
  >;
}

export function ProjectOnboardingPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [workspaceId, setWorkspaceId] = useState(params.get('workspaceId') ?? '');
  const [projectId, setProjectId] = useState(params.get('projectId') ?? '');
  const [projectName, setProjectName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [baseUrl, setBaseUrl] = useState('https://api.flagsmith.com/api/v1');
  const [token, setToken] = useState('');
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [selectedProjectRef, setSelectedProjectRef] = useState('');
  const [environment, setEnvironment] = useState('');
  const [providers, setProviders] = useState<string[]>([]);
  const [repositories, setRepositories] = useState<Array<{ id: string; fullName: string }>>([]);
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [localPaths, setLocalPaths] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const visibleRepos = repositories.filter((repository) =>
    repository.fullName.toLowerCase().includes(repoQuery.trim().toLowerCase()),
  );
  const connected = params.get('connected');

  // An OAuth flow started elsewhere (for example "Reconnect" on Repositories) returns there.
  useEffect(() => {
    if (!connected) return;
    let back: string | null = null;
    try {
      back = window.sessionStorage.getItem(OAUTH_RETURN_KEY);
      window.sessionStorage.removeItem(OAUTH_RETURN_KEY);
    } catch {
      back = null;
    }
    if (back && back.startsWith('/')) {
      navigate(`${back}?connected=${encodeURIComponent(connected)}`, { replace: true });
    }
  }, [connected, navigate]);

  const loadSummary = useCallback(async () => {
    if (!workspaceId || !projectId) return;
    try {
      setSummary(await api.summary(workspaceId, projectId));
      rememberActiveProject({ workspaceId, projectId, projectName: '' });
    } catch (caught) {
      if (isUnauthorized(caught)) navigate('/login');
      else setError(messageOf(caught));
    }
  }, [workspaceId, projectId, navigate]);

  useEffect(() => {
    api
      .me()
      .then((result) => {
        setWorkspaces(result.workspaces);
        if (!workspaceId && result.workspaces[0]) setWorkspaceId(result.workspaces[0].id);
      })
      .catch((caught) => {
        if (isUnauthorized(caught)) navigate('/login');
        else setError(messageOf(caught));
      });
  }, [workspaceId, navigate]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!connected || !workspaceId || !projectId) return;
    api
      .repositories(workspaceId, projectId, connected as 'github' | 'gitlab')
      .then((result) => setRepositories(result.repositories))
      .catch((caught) => setError(messageOf(caught)));
  }, [connected, workspaceId, projectId]);

  const createProject = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!workspaceId) return;
    try {
      const created = await api.createProject(workspaceId, projectName);
      setParams({ workspaceId, projectId: created.id });
      setProjectId(created.id);
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const discover = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!workspaceId || !projectId) return;
    try {
      const result = await api.flagsmithDiscover(workspaceId, projectId, baseUrl, token);
      setDiscovery(result);
      const first = result.projects[0];
      if (first) setSelectedProjectRef(String(first.id));
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const connectFlagsmith = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!workspaceId || !projectId || !selectedProjectRef || !environment) return;
    try {
      await api.flagsmithConnect(workspaceId, projectId, {
        baseUrl,
        token,
        projectRef: selectedProjectRef,
        environments: [{ alias: 'development', environment }],
      });
      setToken('');
      await loadSummary();
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const startOAuth = async (provider: 'github' | 'gitlab'): Promise<void> => {
    if (!workspaceId || !projectId) return;
    try {
      const result = await api.oauthStart(workspaceId, projectId, provider);
      window.location.assign(result.authorizeUrl);
    } catch (caught) {
      setError(messageOf(caught));
    }
  };

  const saveCodebases = async (): Promise<void> => {
    if (!workspaceId || !projectId) return;
    const source: 'github' | 'gitlab' | undefined =
      connected === 'github' ? 'github' : connected === 'gitlab' ? 'gitlab' : undefined;
    const chosen = repositories
      .filter((repository) => selectedRepos.includes(repository.id))
      .map((repository) => ({ ...repository, provider: source }));
    const paths = localPaths
      .split('\n')
      .map((value) => value.trim())
      .filter(Boolean);
    setError(null);
    setSaveMessage(null);
    if (chosen.length === 0 && paths.length === 0) {
      setSaveMessage(
        providers.includes('local')
          ? 'Enter at least one local path, e.g. repos/my-repo.'
          : 'Choose at least one repository, or add a local path.',
      );
      return;
    }
    setSaving(true);
    try {
      await api.selectCodebases(workspaceId, projectId, chosen, paths);
      await loadSummary();
      setSaveMessage(`Saved ${chosen.length + paths.length} codebase(s).`);
    } catch (caught) {
      setSaveMessage(`Could not save: ${messageOf(caught)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="SETUP / STEP 2 OF 2"
        title="Connect a project"
        description="Connect Flagsmith, then choose the codebases this project should scan."
      />
      {error && <p className="field-error">{error}</p>}
      {workspaces.length > 1 && (
        <section className="app-panel">
          <label htmlFor="onboarding-workspace">Workspace</label>
          <select
            id="onboarding-workspace"
            value={workspaceId}
            onChange={(event) => setWorkspaceId(event.target.value)}
          >
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>
        </section>
      )}
      {!projectId && (
        <form className="app-panel app-form" onSubmit={(event) => void createProject(event)}>
          <fieldset className="form-step">
            <legend>Create project</legend>
            <p className="form-hint">
              A user can own multiple projects; each has its own connections.
            </p>
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
            />
            <button className="button button-primary" type="submit">
              Create project
            </button>
          </fieldset>
        </form>
      )}
      {projectId && (
        <>
          <section className="app-panel">
            <h2>1. Connect Flagsmith</h2>
            <p className="form-hint">
              Flagsmith authenticates with an Organisation API token or OIDC trust relationship; a
              user OAuth connect flow is not documented.{' '}
              <a
                href={summary?.flagsmithSignupUrl ?? 'https://flagsmith.com/signup'}
                target="_blank"
                rel="noreferrer"
              >
                Create a Flagsmith account
              </a>{' '}
              first if needed.
            </p>
            {summary?.flagsmith && (
              <p className="form-hint">Connected project: {summary.flagsmith.projectRef}</p>
            )}
            <form className="app-form" onSubmit={(event) => void discover(event)}>
              <label htmlFor="flagsmith-url">Base URL</label>
              <input
                id="flagsmith-url"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
              />
              <label htmlFor="flagsmith-token">Organisation API token</label>
              <input
                id="flagsmith-token"
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
              <button className="button button-primary" type="submit">
                Discover projects
              </button>
            </form>
            {discovery && (
              <form className="app-form" onSubmit={(event) => void connectFlagsmith(event)}>
                <label htmlFor="flagsmith-project">Flagsmith project</label>
                <select
                  id="flagsmith-project"
                  value={selectedProjectRef}
                  onChange={(event) => setSelectedProjectRef(event.target.value)}
                >
                  {discovery.projects.map((project) => (
                    <option key={project.id} value={String(project.id)}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <label htmlFor="flagsmith-environment">Environment</label>
                <select
                  id="flagsmith-environment"
                  value={environment}
                  onChange={(event) => setEnvironment(event.target.value)}
                >
                  <option value="">Choose environment…</option>
                  {(discovery.environmentsByProject[selectedProjectRef] ?? []).map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <button className="button button-primary" type="submit">
                  Save connection
                </button>
              </form>
            )}
          </section>

          <section className="app-panel">
            <h2>2. Add codebase integrations</h2>
            <p className="form-hint">Select any combination of GitHub, GitLab and Local.</p>
            <div className="ob-choices">
              {(['github', 'gitlab'] as const).map((provider) => (
                <div key={provider} className="ob-choice">
                  <label className="ob-check">
                    <input
                      type="checkbox"
                      checked={providers.includes(provider)}
                      onChange={(event) =>
                        setProviders((current) =>
                          event.target.checked
                            ? [...current, provider]
                            : current.filter((item) => item !== provider),
                        )
                      }
                    />
                    <span>{provider === 'github' ? 'GitHub' : 'GitLab'}</span>
                  </label>
                  {providers.includes(provider) && (
                    <button
                      className="button button-ghost"
                      type="button"
                      disabled={!summary?.oauthConfigured[provider]}
                      onClick={() => void startOAuth(provider)}
                    >
                      {summary?.oauthConfigured[provider]
                        ? `Connect ${provider}`
                        : `${provider} OAuth is not configured`}
                    </button>
                  )}
                </div>
              ))}
              <div className="ob-choice">
                <label className="ob-check">
                  <input
                    type="checkbox"
                    checked={providers.includes('local')}
                    onChange={(event) =>
                      setProviders((current) =>
                        event.target.checked
                          ? [...current, 'local']
                          : current.filter((item) => item !== 'local'),
                      )
                    }
                  />
                  <span>Local repository</span>
                </label>
                {providers.includes('local') && (
                  <textarea
                    aria-label="Local paths"
                    placeholder="repos/my-repo (one path per line)"
                    value={localPaths}
                    onChange={(event) => setLocalPaths(event.target.value)}
                  />
                )}
              </div>
            </div>
            {connected && (
              <div className="ob-repos">
                <div className="ob-repos-head">
                  <div>
                    <h3>Repositories from {connected}</h3>
                    <p className="form-hint">
                      {selectedRepos.length} of {repositories.length} selected
                    </p>
                  </div>
                  <div className="ob-repos-actions">
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() =>
                        setSelectedRepos((current) => [
                          ...new Set([...current, ...visibleRepos.map((item) => item.id)]),
                        ])
                      }
                    >
                      Select shown
                    </button>
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => setSelectedRepos([])}
                      disabled={selectedRepos.length === 0}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <input
                  type="search"
                  className="ob-repos-search"
                  placeholder="Search repositories"
                  aria-label="Search repositories"
                  value={repoQuery}
                  onChange={(event) => setRepoQuery(event.target.value)}
                />
                {repositories.length === 0 && (
                  <p className="form-hint">No repositories returned.</p>
                )}
                {repositories.length > 0 && visibleRepos.length === 0 && (
                  <p className="form-hint">No repositories match this search.</p>
                )}
                <ul className="ob-repo-list">
                  {visibleRepos.map((repository) => {
                    const [owner, ...rest] = repository.fullName.split('/');
                    const name = rest.join('/');
                    return (
                      <li key={repository.id}>
                        <label
                          className={
                            selectedRepos.includes(repository.id)
                              ? 'ob-repo ob-repo-selected'
                              : 'ob-repo'
                          }
                        >
                          <input
                            type="checkbox"
                            checked={selectedRepos.includes(repository.id)}
                            onChange={(event) =>
                              setSelectedRepos((current) =>
                                event.target.checked
                                  ? [...current, repository.id]
                                  : current.filter((id) => id !== repository.id),
                              )
                            }
                          />
                          <span className="ob-repo-name">
                            {name ? (
                              <>
                                <small>{owner}/</small>
                                {name}
                              </>
                            ) : (
                              repository.fullName
                            )}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <button
              className="button button-primary"
              type="button"
              disabled={saving}
              onClick={() => void saveCodebases()}
            >
              {saving ? 'Saving…' : 'Save codebase selection'}
            </button>
            {saveMessage && (
              <p className="form-hint" role="status">
                {saveMessage}
              </p>
            )}
            {summary && summary.codebases.length > 0 && (
              <fieldset className="form-step">
                <legend>Saved codebases</legend>
                <ul>
                  {summary.codebases.map((codebase) => (
                    <li key={codebase.id}>
                      {codebase.displayName}{' '}
                      <span className="form-hint">({codebase.provider})</span>
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
          </section>
        </>
      )}
    </>
  );
}

export function DeviceAuthorizePage() {
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [projectId, setProjectId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .me()
      .then((result) => {
        setWorkspaces(result.workspaces);
        setWorkspaceId(result.workspaces[0]?.id ?? '');
      })
      .catch((caught) => {
        if (isUnauthorized(caught)) window.location.assign('/login');
        else setMessage(messageOf(caught));
      });
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    api
      .listProjects(workspaceId)
      .then((result) => {
        setProjects(result.projects);
        setProjectId(result.projects[0]?.id ?? '');
      })
      .catch((caught) => setMessage(messageOf(caught)));
  }, [workspaceId]);

  const confirm = async (): Promise<void> => {
    if (!code.trim() || !workspaceId || !projectId) return;
    setBusy(true);
    setMessage(null);
    try {
      await api.confirmDevice(code.trim(), workspaceId, projectId);
      setAuthorized(true);
      setMessage(
        'Device authorized. You can return to the terminal — the CLI will finish logging in.',
      );
    } catch (caught) {
      setMessage(messageOf(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="CLI / DEVICE AUTHORIZATION"
        title="Authorize FlagDoctor CLI"
        description="Approve the code shown in your terminal and choose which project this CLI may sync reports to."
      />
      <section className="app-panel">
        {message && (
          <p className={authorized ? 'form-hint' : 'field-error'} role="status">
            {message}
          </p>
        )}
        <label htmlFor="device-code">Device code</label>
        <input
          id="device-code"
          value={code}
          placeholder="Paste the code from your terminal"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setCode(event.target.value)}
        />
        <label htmlFor="device-workspace">Workspace</label>
        <select
          id="device-workspace"
          value={workspaceId}
          onChange={(event) => setWorkspaceId(event.target.value)}
        >
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </select>
        <label htmlFor="device-project">Project</label>
        {projects.length === 0 ? (
          <p className="form-hint">
            This workspace has no projects yet. <Link to="/onboarding/project">Create one</Link>,
            then come back to this page.
          </p>
        ) : (
          <select
            id="device-project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        )}
        <button
          className="button button-primary"
          type="button"
          disabled={busy || authorized || !code.trim() || !projectId}
          onClick={() => void confirm()}
        >
          {busy ? 'Authorizing…' : authorized ? 'Authorized' : 'Authorize device'}
        </button>
      </section>
    </>
  );
}
