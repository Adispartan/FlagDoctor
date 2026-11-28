import { LINKS } from '../../data.js';
import type { SummaryDto } from '../../services/apiClient.js';
import { flagsmithStatus } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

interface FlagsmithPanelProps {
  readonly summary: SummaryDto | null;
}

export function FlagsmithPanel({ summary }: FlagsmithPanelProps) {
  const status = flagsmithStatus(summary);
  const mappings = summary?.flagsmith?.environments ?? [];
  return (
    <SettingsSection
      id="flagsmith"
      kicker="FLAGSMITH"
      title="Connection & credentials"
      description="The Organisation API token is configured locally, never in this browser."
    >
      <div className="st-connection-card">
        <div className="st-connection-head">
          <span className="st-integration-mark">FS</span>
          <div>
            <strong>Flagsmith Management API</strong>
            <small>{summary?.flagsmith?.baseUrl ?? 'Base URL not available'}</small>
          </div>
          <span className={`st-status-pill st-status-${status.status}`}>
            {status.status.replaceAll('-', ' ')}
          </span>
        </div>
        <div className="st-meta-grid">
          <div>
            <span>PROJECT REFERENCE</span>
            <strong>{summary?.flagsmith?.projectRef ?? 'Not connected'}</strong>
          </div>
          <div>
            <span>STATUS</span>
            <strong>{summary?.flagsmith?.status ?? 'unavailable'}</strong>
          </div>
          <div>
            <span>ENVIRONMENT ALIASES</span>
            <strong>{mappings.length || 'none'}</strong>
          </div>
        </div>
      </div>

      <div className="st-callout st-callout-security">
        <strong>Security boundary</strong>
        <p>
          The Organisation API token is read by the CLI from <code>FLAGSMITH_TOKEN</code>. It is
          never written to <code>flagdoctor.yaml</code>, stored in browser storage, logged, or
          rendered in this interface. No token field is provided here and no connection test is
          claimed by this page.
        </p>
      </div>
      <pre className="st-code st-code-inline">
        <code>{'# local shell only\nexport FLAGSMITH_TOKEN=<your-organisation-token>'}</code>
      </pre>

      {mappings.length > 0 ? (
        <div className="st-mapping-list">
          {mappings.map((mapping) => (
            <div className="st-mapping" key={mapping.alias}>
              <span>{mapping.alias}</span>
              <i aria-hidden="true">→</i>
              <strong>{mapping.flagsmithEnvironment}</strong>
            </div>
          ))}
        </div>
      ) : (
        <p className="st-muted">
          No explicit environment mappings are configured for this project.
        </p>
      )}

      <a className="st-link" href={LINKS.smokeTest} target="_blank" rel="noreferrer">
        Optional real-account smoke test ↗
      </a>
    </SettingsSection>
  );
}
