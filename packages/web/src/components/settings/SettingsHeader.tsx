import type { ActiveProject } from '../../services/activeProject.js';
import type { SummaryDto } from '../../services/apiClient.js';
import type { Theme } from '../../theme/storage.js';
import { themeLabel } from './helpers.js';

interface SettingsHeaderProps {
  readonly project: ActiveProject | null;
  readonly workspaceName: string | null;
  readonly summary: SummaryDto | null;
  readonly theme: Theme;
}

export function SettingsHeader({ project, workspaceName, summary, theme }: SettingsHeaderProps) {
  const mappings = summary?.flagsmith?.environments.length ?? 0;
  return (
    <header className="st-header">
      <div className="st-header-copy">
        <p className="st-eyebrow">
          <span aria-hidden="true" />
          WORKSPACE / CONTROL CENTRE
        </p>
        <h1 className="st-title">Settings</h1>
        <p className="st-lede">
          Manage project connections, Flagsmith configuration, environment mappings and application
          preferences. No credentials are stored in the browser.
        </p>
      </div>
      <div className="st-header-context">
        <div>
          <span>WORKSPACE</span>
          <strong>{workspaceName ?? 'Not available'}</strong>
        </div>
        <div>
          <span>PROJECT</span>
          <strong>{project?.projectName ?? 'No active project'}</strong>
        </div>
        <div>
          <span>ENVIRONMENTS</span>
          <strong>{mappings} mapped</strong>
        </div>
        <div>
          <span>APPEARANCE</span>
          <strong>{themeLabel(theme)}</strong>
        </div>
      </div>
    </header>
  );
}
