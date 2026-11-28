import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CodeBlock, CopyButton, ErrorState, PageHeader } from '../components/app/ui.js';
import { LINKS } from '../data.js';
import { resolveActiveProject } from '../services/activeProject.js';
import { api, type SummaryDto } from '../services/apiClient.js';
import { importReportToServer, runServerScan } from '../services/scanApi.js';

interface FormState {
  root: string;
  project: string;
  environment: string;
  baseUrl: string;
}

const EMPTY: FormState = {
  root: '.',
  project: '',
  environment: 'production',
  baseUrl: 'https://api.flagsmith.com/api/v1',
};

export function NewScanPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [importError, setImportError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [serverEnv, setServerEnv] = useState('');
  const [serverCodebase, setServerCodebase] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  useEffect(() => {
    resolveActiveProject()
      .then((active) => (active ? api.summary(active.workspaceId, active.projectId) : null))
      .then((result) => {
        setSummary(result);
        setServerEnv(result?.flagsmith?.environments[0]?.alias ?? '');
      })
      .catch(() => setSummary(null));
  }, []);

  const codebases = summary?.codebases ?? [];
  const canRunOnServer = Boolean(summary?.flagsmith) && codebases.length > 0;

  const onRunOnServer = async (): Promise<void> => {
    setRunning(true);
    setRunError(null);
    try {
      const scanId = await runServerScan(serverEnv, serverCodebase || undefined);
      navigate(`/scans/${scanId}`);
    } catch (caught) {
      setRunError(caught instanceof Error ? caught.message : 'The scan could not be run.');
      setRunning(false);
    }
  };

  const command = `npm run flagdoctor -- scan --env ${form.environment || 'production'}`;

  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!form.root.trim()) next.root = 'Repository root is required.';
    if (!form.project.trim()) next.project = 'Project id or name is required.';
    if (!form.environment.trim()) next.environment = 'Environment alias is required.';
    if (!/^https?:\/\/\S+$/.test(form.baseUrl.trim())) next.baseUrl = 'Enter an http(s) base URL.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const update = (key: keyof FormState, value: string): void => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const onImport = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    try {
      const result = await importReportToServer(text);
      if (result.ok) navigate(`/scans/${result.scanId}`);
      else setImportError(result.error);
    } catch (caught) {
      setImportError(caught instanceof Error ? caught.message : 'The report could not be saved.');
    }
  };

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    validate();
  };

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE / NEW SCAN"
        title="Configure a scan"
        description="Run a scan on the server against a saved codebase, or run the CLI locally (after flagdoctor login) and its reports sync here automatically."
      />

      <div className="app-two-column">
        <section className="app-panel">
          <div className="panel-head">
            <h2>Scan configuration</h2>
            <span className="panel-meta">CLI-first workflow</span>
          </div>
          <form className="app-form" onSubmit={onSubmit} noValidate>
            <fieldset className="form-step">
              <legend>
                <span>01</span> Source
              </legend>
              <label htmlFor="scan-root">
                Local repository root
                <input
                  id="scan-root"
                  value={form.root}
                  onChange={(event) => update('root', event.target.value)}
                  aria-invalid={Boolean(errors.root)}
                  aria-describedby={errors.root ? 'root-error' : undefined}
                />
                {errors.root && (
                  <span className="field-error" id="root-error">
                    {errors.root}
                  </span>
                )}
                <small>
                  A path on the machine running the CLI. The browser cannot read it directly.
                </small>
              </label>
            </fieldset>

            <fieldset className="form-step">
              <legend>
                <span>02</span> Flagsmith
              </legend>
              <label htmlFor="scan-project">
                Flagsmith project id or name
                <input
                  id="scan-project"
                  value={form.project}
                  placeholder="e.g. 56836 or payments"
                  onChange={(event) => update('project', event.target.value)}
                  aria-invalid={Boolean(errors.project)}
                  aria-describedby={errors.project ? 'project-error' : undefined}
                />
                {errors.project && (
                  <span className="field-error" id="project-error">
                    {errors.project}
                  </span>
                )}
              </label>

              <label htmlFor="scan-environment">
                Environment alias
                <input
                  id="scan-environment"
                  value={form.environment}
                  placeholder="production"
                  onChange={(event) => update('environment', event.target.value)}
                  aria-invalid={Boolean(errors.environment)}
                  aria-describedby={errors.environment ? 'environment-error' : undefined}
                />
                {errors.environment && (
                  <span className="field-error" id="environment-error">
                    {errors.environment}
                  </span>
                )}
                <small>
                  Mapped explicitly in flagdoctor.yaml — never inferred from a branch name.
                </small>
              </label>

              <label htmlFor="scan-base-url">
                Flagsmith Management API base URL
                <input
                  id="scan-base-url"
                  value={form.baseUrl}
                  onChange={(event) => update('baseUrl', event.target.value)}
                  aria-invalid={Boolean(errors.baseUrl)}
                  aria-describedby={errors.baseUrl ? 'base-url-error' : undefined}
                />
                {errors.baseUrl && (
                  <span className="field-error" id="base-url-error">
                    {errors.baseUrl}
                  </span>
                )}
              </label>
            </fieldset>

            <div className="form-foot">
              <button type="submit" className="button button-ghost">
                Validate configuration
              </button>
              <span className="form-hint">
                No token field — credentials stay in the local environment.
              </span>
            </div>
          </form>
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>Run on the server</h2>
            <span className="panel-meta">Saved codebase + Flagsmith connection</span>
          </div>
          {canRunOnServer ? (
            <div className="app-form">
              <label htmlFor="server-env">
                Environment
                <select
                  id="server-env"
                  value={serverEnv}
                  onChange={(event) => setServerEnv(event.target.value)}
                >
                  {(summary?.flagsmith?.environments ?? []).map((environment) => (
                    <option key={environment.alias} value={environment.alias}>
                      {environment.alias} → {environment.flagsmithEnvironment}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="server-codebase">
                Codebase
                <select
                  id="server-codebase"
                  value={serverCodebase}
                  onChange={(event) => setServerCodebase(event.target.value)}
                >
                  {codebases.map((codebase) => (
                    <option key={codebase.id} value={codebase.id}>
                      {codebase.displayName} ({codebase.provider})
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button button-primary"
                disabled={running || !serverEnv}
                onClick={() => void onRunOnServer()}
              >
                {running ? 'Scanning…' : 'Run scan'}
              </button>
              {runError && <ErrorState message={runError} />}
            </div>
          ) : (
            <p className="panel-copy">
              Connect Flagsmith and add a GitHub, GitLab or local codebase in project onboarding (or{' '}
              <code>flagdoctor init</code> after <code>flagdoctor login</code>) to run scans from
              here. Remote repositories are cloned with the stored OAuth token; tokens stay on the
              server and are never sent to the browser.
            </p>
          )}
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>Run the real command</h2>
            <span className="panel-meta">Local execution</span>
          </div>
          <p className="panel-copy">
            Save the values above into <code>flagdoctor.yaml</code>, set{' '}
            <code>FLAGSMITH_TOKEN</code> in your shell, then run the command below in the repository
            root.
          </p>
          <div className="command-row">
            <code>{command}</code>
            <CopyButton value={command} />
          </div>
          <p className="form-hint">
            After <code>flagdoctor login</code>, scan, graph and analyze reports upload by
            themselves. You can also import a JSON report file below; it is saved to your project.
          </p>

          <div className="import-box">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={(event) => void onImport(event)}
              aria-label="Import a FlagDoctor JSON scan report"
            />
            {importError && <ErrorState message={importError} />}
          </div>

          <CodeBlock
            code={`npm run flagdoctor -- init\nnpm run flagdoctor -- scan --env ${form.environment || 'production'}`}
            label="SETUP"
          />
          <a className="panel-link" href={LINKS.smokeTest} target="_blank" rel="noreferrer">
            Read the manual smoke-test guide ↗
          </a>
        </section>
      </div>
    </>
  );
}
