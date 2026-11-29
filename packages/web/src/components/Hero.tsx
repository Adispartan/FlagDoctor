import { lazy, Suspense, useState } from 'react';
import { LINKS, NODE_DETAILS, type NodeDetail } from '../data.js';
import { useInView } from '../hooks/useInView.js';
import { useTheme } from '../theme/ThemeProvider.js';
import { HamsterLoader } from './ui/HamsterLoader.js';

const FlagNetwork3D = lazy(() => import('./FlagNetwork3D.js'));

interface HeroProps {
  readonly progress: number;
  readonly reducedMotion: boolean;
}

export function Hero({ progress, reducedMotion }: HeroProps) {
  const [selected, setSelected] = useState<NodeDetail | null>(null);
  const { theme } = useTheme();
  const { ref: visualRef, inView } = useInView<HTMLDivElement>(0.05, false);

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

      <div className="hero-visual" style={visualStyle} ref={visualRef}>
        <Suspense
          fallback={
            <HamsterLoader
              size={6}
              label="Loading network visualization"
              className="fd-hamster-loader--overlay"
            />
          }
        >
          <FlagNetwork3D
            progress={reducedMotion ? 0 : progress}
            reducedMotion={reducedMotion}
            active={inView}
            theme={theme}
            onSelect={setSelected}
          />
        </Suspense>
        <div className="visual-caption">
          <span className="caption-pulse" aria-hidden="true" />
          {selected ? 'NODE SELECTED — CLICK EMPTY SPACE TO RESET' : 'SCANNING FLAG RELATIONSHIPS'}
        </div>
        <div className="visual-readout" aria-hidden="true">
          <span>JS / TS / JAVA</span>
          <span>FIELD: 1-BASED</span>
          <span>READ-ONLY</span>
        </div>

        {selected && (
          <aside className="node-detail" aria-live="polite">
            <button type="button" className="node-detail-close" onClick={() => setSelected(null)}>
              DESELECT <span aria-hidden="true">×</span>
            </button>
            <p className="node-detail-rule">{selected.rule}</p>
            <h3>{selected.flag}</h3>
            <p>{selected.message}</p>
            <p className="node-detail-source">
              {selected.file}:{selected.line} · {selected.status.toUpperCase()}
            </p>
            <p className="illustrative">Illustrative node data — not live scan telemetry.</p>
          </aside>
        )}
      </div>

      <div className="node-inspector" role="group" aria-label="Inspect illustrative flag nodes">
        <button type="button" onClick={() => setSelected(null)}>
          RESET VIEW
        </button>
        {NODE_DETAILS.slice(0, 4).map((detail) => (
          <button
            type="button"
            key={detail.flag}
            className={selected?.flag === detail.flag ? 'node-inspector-active' : ''}
            onClick={() => setSelected(detail)}
          >
            {detail.flag}
          </button>
        ))}
      </div>

      <div className="hero-scroll" aria-hidden="true">
        <span>SCROLL TO ENTER THE SYSTEM</span>
        <span className="scroll-line" />
      </div>
    </section>
  );
}
