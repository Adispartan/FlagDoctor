import type { ActiveProject } from '../../services/activeProject.js';
import type { SummaryDto } from '../../services/apiClient.js';
import type { Theme } from '../../theme/storage.js';
import { themeLabel } from './helpers.js';
import { flagsmithStatus, gitProviderStatus } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

interface OverviewPanelProps {
  readonly project: ActiveProject | null;
  readonly workspaceName: string | null;
  readonly summary: SummaryDto | null;
  readonly theme: Theme;
}

export function OverviewPanel({ project, workspaceName, summary, theme }: OverviewPanelProps) {
  const fs = flagsmithStatus(summary);
  const github = gitProviderStatus('github', summary);
  const gitlab = gitProviderStatus('gitlab', summary);
  const items = [
    { label: 'FLAGSMITH', value: fs.status, detail: fs.detail, tone: fs.status },
    { label: 'GITHUB', value: github.status, detail: github.detail, tone: github.status },
    { label: 'GITLAB', value: gitlab.status, detail: gitlab.detail, tone: gitlab.status },
    {
      label: 'CODEBASES',
      value: summary ? String(summary.codebases.length) : '—',
      detail: summary ? 'Registered on this project' : 'Unavailable',
      tone: summary?.codebases.length ? 'connected' : 'not-connected',
    },
    {
      label: 'ENVIRONMENTS',
      value: summary ? String(summary.flagsmith?.environments.length ?? 0) : '—',
      detail: 'Explicit alias mappings',
      tone: summary?.flagsmith?.environments.length ? 'connected' : 'not-connected',
    },
    {
      label: 'APPEARANCE',
      value: themeLabel(theme),
      detail: 'Persisted in this browser',
      tone: 'connected',
    },
  ] as const;

  return (
    <SettingsSection
      id="overview"
      kicker="OVERVIEW"
      title="Configuration at a glance"
      description="All values are read from the active project and the local appearance preference."
    >
      <div className="st-context-line">
        <div>
          <span>WORKSPACE</span>
          <strong>{workspaceName ?? 'Not available'}</strong>
        </div>
        <div>
          <span>PROJECT ID</span>
          <strong>{project?.projectId ?? '—'}</strong>
        </div>
      </div>
      <div className="st-status-grid">
        {items.map((item) => (
          <div
            className={`st-status-card st-status-${item.tone}`}
            key={item.label}
            title={item.detail}
          >
            <span>{item.label}</span>
            <strong>{item.value.replaceAll('-', ' ')}</strong>
            <small>{item.detail}</small>
          </div>
        ))}
      </div>
    </SettingsSection>
  );
}
