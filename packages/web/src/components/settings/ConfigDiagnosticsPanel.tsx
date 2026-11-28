import type { ActiveProject } from '../../services/activeProject.js';
import type { SummaryDto } from '../../services/apiClient.js';
import { settingsDiagnostics } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

interface ConfigDiagnosticsPanelProps {
  readonly project: ActiveProject | null;
  readonly summary: SummaryDto | null;
}

export function ConfigDiagnosticsPanel({ project, summary }: ConfigDiagnosticsPanelProps) {
  const diagnostics = settingsDiagnostics(project, summary);
  const missing = diagnostics.filter((item) => item.tone === 'warn').map((item) => item.label);

  return (
    <SettingsSection
      id="diagnostics"
      kicker="CONFIGURATION DIAGNOSTICS"
      title="Readiness check"
      description="Derived only from API data and the local appearance preference. No score is invented."
    >
      <div className="st-diagnostic-list">
        {diagnostics.map((item) => (
          <div className="st-diagnostic" key={item.label}>
            <span className={`st-dot st-dot-${item.tone}`} aria-hidden="true" />
            <strong>{item.label}</strong>
            <span>{item.detail}</span>
          </div>
        ))}
      </div>
      {missing.length > 0 ? (
        <p className="st-callout st-callout-warning">
          Missing or incomplete: {missing.join(', ')}. Use project onboarding to resolve them.
        </p>
      ) : (
        <p className="st-callout">
          All verifiable project configuration is available for this project.
        </p>
      )}
    </SettingsSection>
  );
}
