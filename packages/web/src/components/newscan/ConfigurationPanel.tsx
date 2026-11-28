import { CopyButton } from '../app/ui.js';
import type { SummaryDto } from '../../services/apiClient.js';
import { buildScanCommand, type ScanFormState } from './helpers.js';

interface ConfigurationPanelProps {
  readonly form: ScanFormState;
  readonly errors: Partial<Record<keyof ScanFormState, string>>;
  readonly touched: Partial<Record<keyof ScanFormState, boolean>>;
  readonly summary: SummaryDto | null;
  readonly validated: boolean;
  readonly onChange: (key: keyof ScanFormState, value: string) => void;
  readonly onValidate: () => void;
}

function SourceBadge({ fromProject }: { readonly fromProject: boolean }) {
  return (
    <span className={fromProject ? 'ns-source ns-source-project' : 'ns-source ns-source-local'}>
      {fromProject ? 'FROM PROJECT' : 'LOCAL VALUE'}
    </span>
  );
}

export function ConfigurationPanel({
  form,
  errors,
  touched,
  summary,
  validated,
  onChange,
  onValidate,
}: ConfigurationPanelProps) {
  const mapping = summary?.flagsmith?.environments.find((item) => item.alias === form.environment);
  const projectFromSummary =
    !touched.project && summary?.flagsmith?.projectRef === form.project && Boolean(form.project);
  const urlFromSummary =
    !touched.baseUrl && summary?.flagsmith?.baseUrl === form.baseUrl && Boolean(form.baseUrl);
  const envFromSummary = Boolean(
    !touched.environment &&
    summary?.flagsmith?.environments.some((item) => item.alias === form.environment),
  );
  const command = buildScanCommand(form.environment);

  return (
    <section className="ns-section" aria-label="Scan configuration">
      <div className="ns-section-head">
        <div>
          <p className="ns-kicker">CLI CONFIGURATION</p>
          <h2>Scan configuration</h2>
        </div>
        <span className="ns-section-note">Used by local CLI runs</span>
      </div>

      <form
        className="ns-form"
        onSubmit={(event) => {
          event.preventDefault();
          onValidate();
        }}
        noValidate
      >
        <fieldset className="ns-fieldset">
          <legend>
            <span>01</span> Codebase
          </legend>
          <label className="ns-field">
            <span className="ns-field-title">
              Local repository root <SourceBadge fromProject={false} />
            </span>
            <input
              value={form.root}
              placeholder="."
              onChange={(event) => onChange('root', event.target.value)}
              aria-invalid={Boolean(errors.root)}
              aria-describedby={errors.root ? 'ns-root-error' : undefined}
            />
            <small>
              Path on the machine running the CLI. The browser never reads this directory.
            </small>
            {errors.root && (
              <p className="ns-field-error" id="ns-root-error">
                {errors.root}
              </p>
            )}
          </label>
        </fieldset>

        <fieldset className="ns-fieldset">
          <legend>
            <span>02</span> Flagsmith
          </legend>
          <label className="ns-field">
            <span className="ns-field-title">
              Flagsmith project id or name <SourceBadge fromProject={Boolean(projectFromSummary)} />
            </span>
            <input
              value={form.project}
              placeholder="e.g. 56836 or payments"
              onChange={(event) => onChange('project', event.target.value)}
              aria-invalid={Boolean(errors.project)}
              aria-describedby={errors.project ? 'ns-project-error' : undefined}
            />
            {errors.project && (
              <p className="ns-field-error" id="ns-project-error">
                {errors.project}
              </p>
            )}
          </label>

          <label className="ns-field">
            <span className="ns-field-title">
              Environment alias <SourceBadge fromProject={envFromSummary} />
            </span>
            <input
              value={form.environment}
              placeholder="production"
              onChange={(event) => onChange('environment', event.target.value)}
              aria-invalid={Boolean(errors.environment)}
              aria-describedby={errors.environment ? 'ns-env-error' : undefined}
            />
            <small>
              {mapping
                ? `Mapped to ${mapping.flagsmithEnvironment} in the active project.`
                : 'No mapping in the active project for this alias. Branch names are never assumed.'}
            </small>
            {errors.environment && (
              <p className="ns-field-error" id="ns-env-error">
                {errors.environment}
              </p>
            )}
          </label>

          <label className="ns-field">
            <span className="ns-field-title">
              Management API base URL <SourceBadge fromProject={Boolean(urlFromSummary)} />
            </span>
            <input
              value={form.baseUrl}
              placeholder="https://api.flagsmith.com/api/v1"
              onChange={(event) => onChange('baseUrl', event.target.value)}
              aria-invalid={Boolean(errors.baseUrl)}
              aria-describedby={errors.baseUrl ? 'ns-url-error' : undefined}
            />
            <small>
              Use your self-hosted URL when applicable. No token field is provided here.
            </small>
            {errors.baseUrl && (
              <p className="ns-field-error" id="ns-url-error">
                {errors.baseUrl}
              </p>
            )}
          </label>
        </fieldset>

        <div className="ns-form-foot">
          <button type="submit" className="button button-ghost">
            Validate configuration
          </button>
          {validated && Object.keys(errors).length === 0 && (
            <span className="ns-valid">Configuration looks complete.</span>
          )}
        </div>

        <div className="ns-command">
          <div>
            <span>GENERATED CLI COMMAND</span>
            <code>{command}</code>
          </div>
          <CopyButton value={command} label="COPY" />
        </div>
      </form>
    </section>
  );
}
