import { useInView } from '../hooks/useInView.js';

const stages = [
  {
    id: '01',
    title: 'Scan',
    text: 'FlagDoctor analyzes JavaScript, TypeScript, and Java source code to identify Flagsmith references.',
    visual: 'scan',
  },
  {
    id: '02',
    title: 'Compare',
    text: 'References are matched against a normalized Flagsmith environment snapshot.',
    visual: 'compare',
  },
  {
    id: '03',
    title: 'Diagnose',
    text: 'Deterministic rules turn mismatches into findings with exact source locations.',
    visual: 'diagnose',
  },
] as const;

export function HowItWorks() {
  const { ref, inView } = useInView<HTMLElement>(0.12);

  return (
    <section className={`section how ${inView ? 'is-visible' : ''}`} id="how-it-works" ref={ref}>
      <div className="section-heading">
        <p className="section-index">02 / PIPELINE</p>
        <h2>
          From source code to signal.
          <br />
          <span className="text-dim">One deterministic path.</span>
        </h2>
      </div>

      <div className="stage-rail">
        <div className="rail-line" aria-hidden="true" />
        {stages.map((stage, index) => (
          <article className={`stage stage-${index + 1}`} key={stage.id}>
            <div className="stage-visual" aria-hidden="true">
              {stage.visual === 'scan' && (
                <div className="visual-scan">
                  <span className="scan-bar" />
                  <span className="scan-line line-a" />
                  <span className="scan-line line-b" />
                  <span className="scan-line line-c active" />
                  <span className="scan-line line-d" />
                </div>
              )}
              {stage.visual === 'compare' && (
                <div className="visual-compare">
                  <span className="compare-block">SRC</span>
                  <span className="compare-links" />
                  <span className="compare-block">ENV</span>
                </div>
              )}
              {stage.visual === 'diagnose' && (
                <div className="visual-diagnose">
                  <span className="diag-row ok">MATCH</span>
                  <span className="diag-row warn">FD004</span>
                  <span className="diag-row error">FD001</span>
                </div>
              )}
            </div>
            <div className="stage-body">
              <p className="stage-id">STAGE {stage.id}</p>
              <h3>{stage.title}</h3>
              <p>{stage.text}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
