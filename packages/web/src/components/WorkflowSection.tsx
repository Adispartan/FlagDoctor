import { useEffect, useState } from 'react';
import { ILLUSTRATIVE_OUTPUT, LINKS, WORKFLOW_COMMANDS } from '../data.js';
import { useInView } from '../hooks/useInView.js';

function CommandText({ command }: { readonly command: string }) {
  return (
    <code>
      {command.split(' ').map((word, index) => (
        <span
          key={`${word}-${index}`}
          className={
            word === 'flagdoctor'
              ? 'cmd-tool'
              : word.startsWith('--')
                ? 'cmd-flag'
                : word === 'npm' || word === 'run'
                  ? 'cmd-keyword'
                  : 'cmd-plain'
          }
        >
          {word}{' '}
        </span>
      ))}
    </code>
  );
}

export function WorkflowSection({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const [copied, setCopied] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(0);
  const { ref, inView } = useInView<HTMLElement>(0.18, false);

  useEffect(() => {
    if (!inView) return;
    if (reducedMotion) {
      setRevealed(WORKFLOW_COMMANDS.length);
      return;
    }
    const timer = window.setInterval(() => {
      setRevealed((current) => {
        if (current >= WORKFLOW_COMMANDS.length) {
          window.clearInterval(timer);
          return current;
        }
        return current + 1;
      });
    }, 520);
    return () => window.clearInterval(timer);
  }, [inView, reducedMotion]);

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
        <p className="section-index">07 / WORKFLOW</p>
        <h2>
          Your workflow. A little more predictable.
          <br />
          <span className="text-dim">Four commands. Clear signal.</span>
        </h2>
        <p className="section-lede">
          Initialize a safe configuration, then scan an explicitly mapped environment. The token is
          read only from the environment.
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
            <div
              className={`terminal-command ${index < revealed ? 'command-revealed' : ''}`}
              key={command}
              style={{ transitionDelay: `${index * 60}ms` }}
            >
              <span className="prompt" aria-hidden="true">
                $
              </span>
              <CommandText command={command} />
              <button type="button" onClick={() => void copy(command, index)}>
                {copied === index ? 'COPIED' : 'COPY'}
              </button>
            </div>
          ))}
        </div>

        <div className="scan-progress" aria-hidden="true">
          <span style={{ width: `${(revealed / WORKFLOW_COMMANDS.length) * 100}%` }} />
        </div>
        <p className="scan-status">
          {revealed < WORKFLOW_COMMANDS.length ? 'PREPARING SCAN…' : 'SCAN COMPLETE · 4 FINDINGS'}
        </p>

        <pre className="terminal-output">{ILLUSTRATIVE_OUTPUT}</pre>

        <div className="finding-summary">
          <span className="h-finding error">2 ERROR</span>
          <span className="h-finding warning">1 WARNING</span>
          <span className="h-finding info">1 INFO</span>
        </div>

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
