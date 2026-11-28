import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider.js';
import { getStartedHref } from '../auth/getStartedHref.js';
import { LINKS } from '../data.js';
import { useInView } from '../hooks/useInView.js';

export function FinalCTA() {
  const { ref, inView } = useInView<HTMLElement>(0.2);
  const { status } = useAuth();

  return (
    <section className={`final-cta ${inView ? 'is-visible' : ''}`} id="get-started" ref={ref}>
      <div className="cta-orb" aria-hidden="true" />
      <svg className="cta-network" viewBox="0 0 900 320" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => {
          const x = 90 + index * 90;
          const y = 160 + Math.sin(index * 1.1) * 44;
          const nextX = 90 + (index + 1) * 90;
          const nextY = 160 + Math.sin((index + 1) * 1.1) * 44;
          return (
            <g key={index} style={{ transitionDelay: `${index * 90}ms` }}>
              {index < 8 && <line x1={x} y1={y} x2={nextX} y2={nextY} className="cta-link" />}
              <circle cx={x} cy={y} r={index % 4 === 0 ? 4 : 2.6} className="cta-node" />
            </g>
          );
        })}
      </svg>
      <div className="cta-content">
        <p className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          SCAN COMPLETE
        </p>
        <h2>
          Know what your code is pointing to.
          <br />
          <span className="text-dim">Not what you hoped it was.</span>
        </h2>
        <p>Scan your code. Compare your environment. Find the flags that need attention.</p>
        <div className="hero-actions">
          <Link className="button button-primary" to={getStartedHref(status)}>
            Get Started <span aria-hidden="true">→</span>
          </Link>
          <Link className="button button-ghost" to="/onboarding/project">
            Connect integrations <span aria-hidden="true">→</span>
          </Link>
          <a className="button button-ghost" href={LINKS.github} target="_blank" rel="noreferrer">
            Explore the Repository <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  );
}
