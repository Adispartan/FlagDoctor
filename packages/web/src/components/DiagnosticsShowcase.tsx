import { DIAGNOSTICS, LINKS, type DiagnosticInfo } from '../data.js';
import { useInView } from '../hooks/useInView.js';

function StackCard({ item, index }: { readonly item: DiagnosticInfo; readonly index: number }) {
  const { ref, inView } = useInView<HTMLElement>(0.45, false);

  return (
    <article
      ref={ref}
      className={`stack-card ${inView ? 'stack-active' : ''}`}
      style={{ top: `${72 + index * 26}px`, zIndex: index + 1 }}
    >
      <div className="stack-card-inner">
        <div className="stack-head">
          <span className="stack-rule">{item.rule}</span>
          <span className={`severity-pill sev-${item.severity}`}>
            {item.severity.toUpperCase()}
          </span>
          <span className="stack-number">0{index + 1}</span>
        </div>
        <div className="stack-content">
          <div>
            <h3>{item.name}</h3>
            <p>{item.summary}</p>
            <pre className="mini-code">
              <code>{item.code}</code>
            </pre>
          </div>
          <div className="stack-finding">
            <p className="stack-finding-label">ILLUSTRATIVE FINDING</p>
            <pre>{item.finding}</pre>
          </div>
        </div>
      </div>
    </article>
  );
}

export function DiagnosticsShowcase() {
  return (
    <section className="section stacked" id="diagnostics">
      <div className="section-heading">
        <p className="section-index">04 / DIAGNOSTICS</p>
        <h2>
          Every warning has a reason.
          <br />
          <span className="text-dim">And a location.</span>
        </h2>
        <p className="section-lede">
          Findings are deterministic, evidence-backed, and produced by the same core engine used by
          the CLI.
        </p>
      </div>

      <div className="stack-viewport">
        {DIAGNOSTICS.map((item, index) => (
          <StackCard item={item} index={index} key={item.rule} />
        ))}
      </div>

      <a className="console-link" href={LINKS.rules} target="_blank" rel="noreferrer">
        Read the rule implementation ↗
      </a>
    </section>
  );
}
