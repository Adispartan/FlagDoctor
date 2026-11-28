import { CopyButton } from '../app/ui.js';
import { WORKFLOW_COMMANDS } from '../../data.js';

const STEPS = [
  {
    number: '01',
    title: 'Configure',
    detail: 'Set repository root, project and environment aliases in flagdoctor.yaml.',
  },
  {
    number: '02',
    title: 'Scan locally',
    detail: 'Run the real CLI against a local source tree. No code is executed.',
  },
  {
    number: '03',
    title: 'Import',
    detail: 'Bring the JSON report into this workspace to investigate findings.',
  },
] as const;

export function WorkflowGuide() {
  const commandText = WORKFLOW_COMMANDS.join('\n');

  return (
    <section className="dash-section" aria-label="Workflow guide">
      <div className="dash-section-head">
        <div>
          <p className="dash-kicker">NEXT STEPS</p>
          <h2>From source to signal</h2>
        </div>
        <span className="dash-section-note">Local CLI · read-only scans</span>
      </div>

      <div className="dash-workflow">
        <ol className="dash-steps">
          {STEPS.map((step) => (
            <li className="dash-step" key={step.number}>
              <span className="dash-step-index" aria-hidden="true">
                {step.number}
              </span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="dash-terminal">
          <div className="dash-terminal-bar">
            <span className="dash-terminal-lights" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>terminal</span>
            <CopyButton value={commandText} label="COPY COMMANDS" />
          </div>
          <div className="dash-terminal-body">
            {WORKFLOW_COMMANDS.map((command) => (
              <p key={command}>
                <span aria-hidden="true">$</span> <code>{command}</code>
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
