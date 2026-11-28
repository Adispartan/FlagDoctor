import type { SummaryDto } from '../../services/apiClient.js';
import { CopyButton } from '../app/ui.js';
import { SAFE_CONFIG_TEMPLATE, yamlTokens } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

interface ConfigurationPanelProps {
  readonly summary: SummaryDto | null;
}

export function ConfigurationPanel({ summary }: ConfigurationPanelProps) {
  const lines = yamlTokens(SAFE_CONFIG_TEMPLATE);
  const mappings = summary?.flagsmith?.environments ?? [];
  return (
    <SettingsSection
      id="configuration"
      kicker="CONFIGURATION"
      title="flagdoctor.yaml"
      description="Only the fields below are accepted. Unknown or secret-looking keys are rejected."
    >
      <div className="st-code-block">
        <div className="st-code-head">
          <span>SAFE CONFIG TEMPLATE</span>
          <CopyButton value={SAFE_CONFIG_TEMPLATE} label="COPY YAML" />
        </div>
        <pre>
          {lines.map((line, index) => (
            <code className={`st-yaml-${line.kind}`} key={`${index}-${line.text}`}>
              {line.text || ' '}
            </code>
          ))}
        </pre>
      </div>

      <div className="st-explanation-grid">
        <div>
          <strong>Why aliases are needed</strong>
          <p>
            An environment alias is the name you pass to <code>--env</code>. It is mapped explicitly
            to a Flagsmith environment; a branch name is never assumed to be an environment.
          </p>
        </div>
        <div>
          <strong>How scanning uses them</strong>
          <p>
            The selected alias is resolved through this mapping before the scanner fetches a
            snapshot and evaluates rules. Aliases are stored with the project after setup.
          </p>
        </div>
      </div>

      <div className="st-callout">
        <strong>Configured mappings for this project</strong>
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
            None yet. Configure aliases in project onboarding or with flagdoctor init.
          </p>
        )}
      </div>
    </SettingsSection>
  );
}
