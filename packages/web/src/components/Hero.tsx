import { lazy, Suspense } from 'react';
import { LINKS } from '../data.js';

const FlagNetwork3D = lazy(() => import('./FlagNetwork3D.js'));

interface HeroProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
}

export function Hero({ progress, reducedMotion }: HeroProps) {
  const copyStyle = reducedMotion
    ? undefined
    : {
        opacity: Math.max(0.2, 1 - progress * 1.15),
        transform: `translate3d(0, ${Math.round(-progress * 62)}px, 0)`,
      };
  const visualStyle = reducedMotion
    ? undefined
    : {
        transform: `scale(${1 + progress * 0.05}) translate3d(0, ${Math.round(progress * 26)}px, 0)`,
      };

  return (
    <section className="hero" id="product" aria-labelledby="hero-title">
      <div className="hero-copy" style={copyStyle}>
        <p className="eyebrow">
          <span className="eyebrow-dot" aria-hidden="true" />
          FEATURE FLAG INTELLIGENCE SYSTEM
        </p>
        <h1 id="hero-title">
          <span>Your feature flags.</span>
          <span className="hero-title-accent">Under control.</span>
        </h1>
        <p className="hero-lede">
          Find missing, archived, and incorrectly typed Flagsmith references before they become
          problems in your codebase.
        </p>
        <div className="hero-actions">
          <a className="button button-primary" href="#diagnostics">
            Explore FlagDoctor <span aria-hidden="true">→</span>
          </a>
          <a className="button button-ghost" href={LINKS.github} target="_blank" rel="noreferrer">
            View on GitHub <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="hero-signals" aria-label="Engine capabilities">
          <span>AST REFERENCE EXTRACTION</span>
          <span>ENVIRONMENT SNAPSHOT</span>
          <span>DETERMINISTIC RULES</span>
        </div>
      </div>

      <div className="hero-visual" style={visualStyle}>
        <Suspense fallback={<div className="network-loading" aria-hidden="true" />}>
          <FlagNetwork3D progress={reducedMotion ? 0 : progress} reducedMotion={reducedMotion} />
        </Suspense>
        <div className="visual-caption">
          <span className="caption-pulse" aria-hidden="true" />
          SCANNING FLAG RELATIONSHIPS
        </div>
        <div className="visual-readout" aria-hidden="true">
          <span>JS / TS / JAVA</span>
          <span>FIELD: 1-BASED</span>
          <span>READ-ONLY</span>
        </div>
      </div>

      <div className="hero-scroll" aria-hidden="true">
        <span>SCROLL TO ENTER THE SYSTEM</span>
        <span className="scroll-line" />
      </div>
    </section>
  );
}
