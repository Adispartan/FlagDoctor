import { LINKS } from '../data.js';

export function FinalCTA() {
  return (
    <section className="final-cta" id="get-started">
      <div className="cta-orb" aria-hidden="true" />
      <div className="cta-content">
        <p className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          END OF SCAN
        </p>
        <h2>
          Don&apos;t let forgotten flags
          <br />
          become tomorrow&apos;s bugs.
        </h2>
        <p>Scan your code. Compare your environment. Find the flags that need attention.</p>
        <div className="hero-actions">
          <a className="button button-primary" href="#workflow">
            Get Started <span aria-hidden="true">→</span>
          </a>
          <a className="button button-ghost" href={LINKS.github} target="_blank" rel="noreferrer">
            Explore the Repository <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  );
}
