import { Link } from 'react-router-dom';
import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';
import { CopyButton } from '../app/ui.js';
import { CLI_COMMANDS } from './helpers.js';
import { SettingsSection } from './SettingsSection.js';

function CommandLine({ command }: { readonly command: string }) {
  return (
    <code>
      {command.split(' ').map((word, index) => (
        <span
          key={`${word}-${index}`}
          className={
            word.startsWith('--')
              ? 'st-token-flag'
              : ['npm', 'run'].includes(word)
                ? 'st-token-keyword'
                : 'st-token-plain'
          }
        >
          {word}{' '}
        </span>
      ))}
    </code>
  );
}

export function CliWorkflowPanel() {
  return (
    <SettingsSection
      id="cli"
      kicker="CLI & DEVELOPER TOOLS"
      title="Local workflow"
      description="Supported commands from the current CLI. Every command can be copied."
      action={
        <AnimatedActionButton
          label="New Scan"
          icon={<span aria-hidden="true">→</span>}
          to="/scans/new"
        />
      }
    >
      <div className="st-command-list">
        {CLI_COMMANDS.map((item) => (
          <article className="st-command" key={item.id}>
            <div className="st-command-copy">
              <strong>{item.label}</strong>
              <p>{item.description}</p>
            </div>
            <div className="st-command-shell">
              <CommandLine command={item.command} />
              <CopyButton value={item.command} label="COPY" />
            </div>
          </article>
        ))}
      </div>
      <div className="st-callout">
        <strong>Two different credentials</strong>
        <p>
          <code>flagdoctor login</code> authorizes the CLI in the browser using a device code and
          stores a project-scoped CLI credential. The Flagsmith Organisation token is configured
          separately in your local environment and is never requested by the browser.
        </p>
        <Link className="st-link" to="/device">
          Open device authorization →
        </Link>
      </div>
      <p className="st-muted">
        Run a scan locally, then import its JSON report from New Scan to inspect findings in the
        dashboard.
      </p>
    </SettingsSection>
  );
}
