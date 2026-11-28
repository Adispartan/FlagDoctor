import { Link } from 'react-router-dom';
import type { SummaryDto } from '../../services/apiClient.js';
import { flagsmithStatus, gitProviderStatus } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

interface IntegrationsPanelProps {
  readonly summary: SummaryDto | null;
}

export function IntegrationsPanel({ summary }: IntegrationsPanelProps) {
  const fs = flagsmithStatus(summary);
  const github = gitProviderStatus('github', summary);
  const gitlab = gitProviderStatus('gitlab', summary);
  const localCount = summary?.codebases.filter((item) => item.provider === 'local').length ?? 0;
  const remoteCount = summary?.codebases.filter((item) => item.provider !== 'local').length ?? 0;

  const integrations = [
    {
      id: 'flagsmith',
      name: 'Flagsmith',
      mark: 'FS',
      status: fs,
      detail: summary?.flagsmith?.projectRef
        ? `Project ${summary.flagsmith.projectRef}`
        : 'No project reference available',
      count: `${summary?.flagsmith?.environments.length ?? 0} environment mapping(s)`,
    },
    {
      id: 'github',
      name: 'GitHub',
      mark: 'GH',
      status: github,
      detail: github.detail,
      count: `${remoteCount} remote codebase(s)`,
    },
    {
      id: 'gitlab',
      name: 'GitLab',
      mark: 'GL',
      status: gitlab,
      detail: gitlab.detail,
      count: 'Provider repository access',
    },
    {
      id: 'local',
      name: 'Local codebases',
      mark: 'LF',
      status: {
        status: localCount > 0 ? ('connected' as const) : ('not-connected' as const),
        detail:
          localCount > 0 ? 'Registered within the scan root' : 'No local directory registered',
      },
      count: `${localCount} local codebase(s)`,
    },
  ];

  return (
    <SettingsSection
      id="connections"
      kicker="PROJECT & CONNECTIONS"
      title="Integrations"
      description="Connected services and codebases for the active project."
      action={
        <Link className="button button-ghost" to="/onboarding/project">
          Edit connections →
        </Link>
      }
    >
      <div className="st-integration-list">
        {integrations.map((integration) => (
          <article className="st-integration" key={integration.id}>
            <span className="st-integration-mark">{integration.mark}</span>
            <div className="st-integration-copy">
              <strong>{integration.name}</strong>
              <small>{integration.detail}</small>
            </div>
            <span className={`st-status-pill st-status-${integration.status.status}`}>
              {integration.status.status.replaceAll('-', ' ')}
            </span>
            <span className="st-integration-count">{integration.count}</span>
          </article>
        ))}
      </div>
    </SettingsSection>
  );
}
