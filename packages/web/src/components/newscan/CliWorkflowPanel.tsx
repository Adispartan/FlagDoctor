import { Link } from 'react-router-dom';
import { CopyButton } from '../app/ui.js';
import { CLI_BIN, CLI_INSTALL_COMMAND, cliLoginCommand } from '../../services/cliCommands.js';
import { buildScanCommand } from './helpers.js';

interface CliWorkflowPanelProps {
  readonly environment: string;
  readonly smokeTestUrl: string;
}

export function CliWorkflowPanel({ environment, smokeTestUrl }: CliWorkflowPanelProps) {
  const alias = environment || 'production';
  const commands = [
    { label: 'Install the CLI', command: CLI_INSTALL_COMMAND },
    { label: 'Authorize this CLI in the browser', command: cliLoginCommand() },
    { label: 'Prefill config from the active project', command: `${CLI_BIN} init` },
    { label: 'Run the scan in your repository root', command: buildScanCommand(alias) },
    { label: 'Inspect the flag impact map', command: `${CLI_BIN} graph --env ${alias}` },
  ];

  return (
    <section className="ns-section" aria-label="Local CLI workflow">
      <div className="ns-section-head">
        <div>
          <p className="ns-kicker">LOCAL EXECUTION</p>
          <h2>Run the real CLI</h2>
        </div>
        <span className="ns-section-note">Reports sync after login</span>
      </div>

      <div className="ns-cli-body">
        <p className="ns-copy">
          The CLI scans a local checkout without executing repository code. After <code>login</code>
          , scan, graph and analyze reports upload to this project automatically. The Flagsmith
          Organisation token stays in your local environment — never in the browser.
        </p>
        <div className="ns-terminal">
          <div className="ns-terminal-bar">
            <span className="ns-terminal-lights" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>terminal</span>
          </div>
          <ol className="ns-command-list">
            {commands.map((item, index) => (
              <li key={item.command}>
                <div className="ns-command-label">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  {item.label}
                </div>
                <div className="ns-command-line">
                  <code>
                    <span aria-hidden="true">$</span>{' '}
                    {item.command.split(' ').map((word, wordIndex) => (
                      <span
                        key={`${word}-${wordIndex}`}
                        className={
                          word.startsWith('--')
                            ? 'ns-token-flag'
                            : ['npm', 'run'].includes(word)
                              ? 'ns-token-keyword'
                              : 'ns-token-plain'
                        }
                      >
                        {word}{' '}
                      </span>
                    ))}
                  </code>
                  <CopyButton value={item.command} label="COPY" />
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="ns-cli-links">
          <Link className="ns-link" to="/device">
            Device authorization →
          </Link>
          <a className="ns-link" href={smokeTestUrl} target="_blank" rel="noreferrer">
            Manual smoke-test guide ↗
          </a>
        </div>
      </div>
    </section>
  );
}
