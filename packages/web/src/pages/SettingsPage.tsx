import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CodeBlock, PageHeader } from '../components/app/ui.js';
import { resolveActiveProject, type ActiveProject } from '../services/activeProject.js';
import { api, type SummaryDto } from '../services/apiClient.js';
import { LINKS, WORKFLOW_COMMANDS } from '../data.js';
import { useTheme } from '../theme/ThemeProvider.js';

export function SettingsPage() {
  const { theme } = useTheme();
  const [project, setProject] = useState<ActiveProject | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);

  useEffect(() => {
    resolveActiveProject()
      .then(async (active) => {
        setProject(active);
        if (active) setSummary(await api.summary(active.workspaceId, active.projectId));
      })
      .catch((caught: unknown) =>
        setProjectError(caught instanceof Error ? caught.message : 'Could not load the project.'),
      );
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE / SETTINGS"
        title="Settings & integrations"
        description="Configuration for the local CLI scanner. No credentials are stored in the browser."
      />

      <div className="settings-grid">
        <section className="app-panel">
          <div className="panel-head">
            <h2>00 / Project connections</h2>
            <span className="panel-meta">Live from the API</span>
          </div>
          {projectError && <p className="field-error">{projectError}</p>}
          {!project && !projectError && (
            <p className="panel-copy">
              No project yet. <Link to="/onboarding/project">Create one</Link> to connect Flagsmith
              and your codebases.
            </p>
          )}
          {project && summary && (
            <>
              <div className="detail-line">
                <span>PROJECT</span>
                <strong>{project.projectName}</strong>
              </div>
              <div className="detail-line">
                <span>FLAGSMITH</span>
                <strong>
                  {summary.flagsmith
                    ? `${summary.flagsmith.status} · project ${summary.flagsmith.projectRef}`
                    : 'not connected'}
                </strong>
              </div>
              <div className="detail-line">
                <span>ENVIRONMENTS</span>
                <strong>
                  {summary.flagsmith?.environments
                    .map((item) => `${item.alias} → ${item.flagsmithEnvironment}`)
                    .join(', ') || 'none mapped'}
                </strong>
              </div>
              <div className="detail-line">
                <span>GIT PROVIDERS</span>
                <strong>
                  {summary.oauth.filter((item) => !item.revoked).map((item) => item.provider).join(', ') ||
                    'none connected'}
                </strong>
              </div>
              <div className="detail-line">
                <span>CODEBASES</span>
                <strong>{summary.codebases.length}</strong>
              </div>
              <Link className="panel-link" to="/onboarding/project">
                Edit connections →
              </Link>
            </>
          )}
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>01 / Flagsmith connection</h2>
            <span className="panel-meta">CLI-managed</span>
          </div>
          <p className="panel-copy">
            The Organisation API token is read by the CLI from <code>FLAGSMITH_TOKEN</code>. It is
            never written to <code>flagdoctor.yaml</code>, stored in browser storage, logged, or
            rendered in this interface. There is no browser-side credential flow, so no connection
            test is claimed here.
          </p>
          <CodeBlock
            code={'# local shell only\nexport FLAGSMITH_TOKEN=<your-organisation-token>'}
            label="ENVIRONMENT"
          />
          <div className="security-note">
            <strong>Security model</strong>
            <p>
              The configuration schema rejects secret-looking keys. Remote Flagsmith access is
              read-only and handled by the core adapter, not by this page.
            </p>
          </div>
          <a className="panel-link" href={LINKS.smokeTest} target="_blank" rel="noreferrer">
            Optional real-account smoke test ↗
          </a>
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>02 / Configuration fields</h2>
            <span className="panel-meta">flagdoctor.yaml</span>
          </div>
          <p className="panel-copy">
            Only the fields below are supported by the current parser. Unknown or secret-looking
            keys are rejected.
          </p>
          <CodeBlock
            code={`version: 1
repository:
  root: .
  include: []
  exclude: []
flagsmith:
  baseUrl: https://api.flagsmith.com/api/v1
  project: your-project-id-or-name
  environments:
    development: Development
    production: Production`}
            label="SAFE CONFIG TEMPLATE"
          />
          <p className="form-hint">
            Environment aliases are explicit. A branch name is never assumed to be a Flagsmith
            environment.
          </p>
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>03 / Appearance</h2>
            <span className="panel-meta">Saved locally</span>
          </div>
          <p className="panel-copy">
            Current theme: <strong>{theme.toUpperCase()}</strong>. Dark is the product default. Use
            the toggle in the application header to switch; your choice persists across routes and
            refreshes.
          </p>
          <p className="form-hint">Reduced-motion preferences are respected across all pages.</p>
        </section>

        <section className="app-panel">
          <div className="panel-head">
            <h2>04 / CLI workflow</h2>
            <span className="panel-meta">Supported commands</span>
          </div>
          <CodeBlock code={WORKFLOW_COMMANDS.join('\n')} />
          <p className="panel-copy">
            Run a scan locally, then import the JSON report from{' '}
            <Link to="/scans/new">New Scan</Link> to inspect findings in the dashboard.
          </p>
        </section>
      </div>
    </>
  );
}
