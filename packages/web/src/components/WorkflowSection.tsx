import { useState } from 'react';
import { ILLUSTRATIVE_OUTPUT, LINKS, WORKFLOW_COMMANDS } from '../data.js';
import { useInView } from '../hooks/useInView.js';

export function WorkflowSection() {
  const [copied, setCopied] = useState<number | null>(null);
  const { ref, inView } = useInView<HTMLElement>(0.12);

  const copy = async (command: string, index: number): Promise<void> => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(index);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  return (
    <section className={`section workflow ${inView ? 'is-visible' : ''}`} id="workflow" ref={ref}>
      <div className="section-heading">
        <p className="section-index">05 / WORKFLOW</p>
        <h2>
          Bring your flags under control.
          <br />
          <span className="text-dim">From your terminal.</span>
        </h2>
        <p className="section-lede">
          Start from a local repository, supply an Organisation API token through the environment,
          and scan an explicitly mapped environment.
        </p>
      </div>

      <div className="terminal">
        <div className="terminal-bar">
          <span className="terminal-lights" aria-hidden="true">
            <i /> <i /> <i />
          </span>
          <span>flagdoctor — local scan</span>
          <span className="terminal-bar-meta">READ-ONLY</span>
        </div>
        <div className="terminal-commands">
          {WORKFLOW_COMMANDS.map((command, index) => (
            <div className="terminal-command" key={command}>
              <span className="prompt" aria-hidden="true">
                $
              </span>
              <code>{command}</code>
              <button type="button" onClick={() => void copy(command, index)}>
                {copied === index ? 'COPIED' : 'COPY'}
              </button>
            </div>
          ))}
        </div>
        <pre className="terminal-output">{ILLUSTRATIVE_OUTPUT}</pre>
        <div className="terminal-foot">
          <span className="illustrative">Illustrative output — not a recorded live scan.</span>
          <a href={LINKS.smokeTest} target="_blank" rel="noreferrer">
            Manual smoke test guide ↗
          </a>
        </div>
      </div>
      <p className="workflow-note">
        The Organisation API token is never written to <code>flagdoctor.yaml</code>. It is read only
        from <code>FLAGSMITH_TOKEN</code>.
      </p>
    </section>
  );
}
