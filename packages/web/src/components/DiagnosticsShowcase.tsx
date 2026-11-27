import { useRef, useState, type KeyboardEvent } from 'react';
import { DIAGNOSTICS, LINKS } from '../data.js';
import { useInView } from '../hooks/useInView.js';

export function DiagnosticsShowcase() {
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { ref, inView } = useInView<HTMLElement>(0.12);
  const active = DIAGNOSTICS[selected]!;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % DIAGNOSTICS.length
        : (index - 1 + DIAGNOSTICS.length) % DIAGNOSTICS.length;
    setSelected(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section
      className={`section diagnostics ${inView ? 'is-visible' : ''}`}
      id="diagnostics"
      ref={ref}
    >
      <div className="section-heading">
        <p className="section-index">03 / DIAGNOSTICS</p>
        <h2>
          Know what is wrong.
          <br />
          <span className="text-dim">Know where to look.</span>
        </h2>
        <p className="section-lede">
          Four deterministic rules, evaluated from AST-derived references and a successfully fetched
          Flagsmith snapshot.
        </p>
      </div>

      <div className="console">
        <div className="console-tabs" role="tablist" aria-label="Diagnostic rules">
          {DIAGNOSTICS.map((item, index) => (
            <button
              key={item.rule}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`tab-${item.rule}`}
              aria-selected={selected === index}
              aria-controls="diagnostic-panel"
              tabIndex={selected === index ? 0 : -1}
              className={`console-tab ${selected === index ? 'tab-active' : ''}`}
              onClick={() => setSelected(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className={`tab-severity sev-${item.severity}`} aria-hidden="true" />
              {item.rule}
            </button>
          ))}
        </div>

        <div
          className="console-body"
          id="diagnostic-panel"
          role="tabpanel"
          aria-labelledby={`tab-${active.rule}`}
        >
          <div className="console-detail" key={active.rule}>
            <div className="detail-head">
              <span className="detail-rule">{active.rule}</span>
              <span className={`severity-pill sev-${active.severity}`}>
                {active.severity.toUpperCase()}
              </span>
            </div>
            <h3>{active.name}</h3>
            <p>{active.summary}</p>
            <pre className="mini-code">
              <code>{active.code}</code>
            </pre>
          </div>
          <div className="console-output" key={`${active.rule}-output`}>
            <div className="output-head">
              <span>FINDING</span>
              <span className="output-dots" aria-hidden="true">
                <i /> <i /> <i />
              </span>
            </div>
            <pre>{active.finding}</pre>
            <p className="illustrative">Illustrative finding — not a live repository result.</p>
          </div>
        </div>

        <a className="console-link" href={LINKS.rules} target="_blank" rel="noreferrer">
          Read the rule implementation ↗
        </a>
      </div>
    </section>
  );
}
