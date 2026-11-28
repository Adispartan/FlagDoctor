import { useInView } from '../hooks/useInView.js';

const codeLines = [
  { number: 1, text: 'import flagsmith from "@flagsmith/flagsmith";', mark: '' },
  { number: 2, text: '', mark: '' },
  { number: 3, text: "if (flagsmith.hasFeature('new_checkout')) {", mark: 'missing' },
  { number: 4, text: '  enableCheckout();', mark: '' },
  { number: 5, text: '}', mark: '' },
  { number: 6, text: "if (flagsmith.hasFeature('legacy_banner')) {", mark: 'archived' },
  { number: 7, text: '  showBanner();', mark: '' },
  { number: 8, text: '}', mark: '' },
  { number: 9, text: 'const size: number = getValue(font_size);', mark: 'dynamic' },
];

const signals = [
  { rule: 'FD001', label: 'MISSING', tone: 'error', detail: 'No matching feature in snapshot' },
  { rule: 'FD002', label: 'ARCHIVED', tone: 'error', detail: 'Feature exists but is archived' },
  { rule: 'FD004', label: 'TYPE', tone: 'warning', detail: 'Value type cannot be proven safe' },
  { rule: 'FD006', label: 'DYNAMIC', tone: 'info', detail: 'Name cannot be resolved statically' },
] as const;

export function ProblemSection() {
  const { ref, inView } = useInView<HTMLElement>(0.18);

  return (
    <section
      className={`section problem problem-overlap ${inView ? 'is-visible' : ''}`}
      id="problem"
      ref={ref}
    >
      <div className="section-heading">
        <p className="section-index">01 / THE PROBLEM</p>
        <h2>
          Shipping flags is easy.
          <br />
          <span className="text-dim">Managing them is another story.</span>
        </h2>
      </div>

      <div className="problem-grid">
        <div className="code-panel">
          <div className="panel-bar">
            <span>checkout.ts</span>
            <span className="panel-bar-meta">SOURCE / TS</span>
          </div>
          <pre className="code-block">
            {codeLines.map((line) => (
              <code
                key={line.number}
                className={`code-line ${line.mark ? `code-${line.mark}` : ''}`}
              >
                <span className="line-num">{String(line.number).padStart(2, '0')}</span>
                <span>{line.text || ' '}</span>
              </code>
            ))}
          </pre>
          <p className="illustrative">
            Illustrative source fragment — not output from a live scan.
          </p>
        </div>

        <div className="signal-column">
          <div className="signal-trace" aria-hidden="true">
            <span className="trace-line" />
            <span className="trace-node trace-node-a" />
            <span className="trace-node trace-node-b" />
            <span className="trace-node trace-node-c" />
          </div>
          {signals.map((signal, index) => (
            <div
              className={`signal-row signal-${signal.tone}`}
              key={signal.rule}
              style={{ transitionDelay: `${index * 110}ms` }}
            >
              <span className="signal-rule">{signal.rule}</span>
              <span className="signal-label">{signal.label}</span>
              <span className="signal-detail">{signal.detail}</span>
              <span className={`signal-dot dot-${signal.tone}`} aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
