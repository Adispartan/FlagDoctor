import { lazy, Suspense, useState } from 'react';
import type { NodeDetail } from '../data.js';
import { useInView } from '../hooks/useInView.js';
import { useScrollProgress } from '../hooks/useScrollProgress.js';
import { useTheme } from '../theme/ThemeProvider.js';
import { HamsterLoader } from './ui/HamsterLoader.js';

const BridgeScene3D = lazy(() => import('./BridgeScene3D.js'));

export function BridgeSection({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const { ref: sectionRef, progress } = useScrollProgress<HTMLElement>();
  const { ref: sceneRef, inView } = useInView<HTMLDivElement>(0.05, false);
  const { theme } = useTheme();
  const [selected, setSelected] = useState<NodeDetail | null>(null);

  return (
    <section className="section bridge-section" id="bridge" ref={sectionRef}>
      <div className="section-heading">
        <p className="section-index">05 / SOURCE ↔ ENVIRONMENT</p>
        <h2>
          Two worlds. One truth.
          <br />
          <span className="text-dim">Follow the connections.</span>
        </h2>
        <p className="section-lede">
          Hover a source reference or a flag to reveal its link. Click to inspect an illustrative
          relationship. Scroll to move through the bridge.
        </p>
      </div>

      <div className="bridge-wrap" ref={sceneRef}>
        <Suspense
          fallback={
            <HamsterLoader
              size={6}
              label="Loading relationship bridge"
              className="fd-hamster-loader--overlay"
            />
          }
        >
          <BridgeScene3D
            progress={reducedMotion ? 0 : progress}
            reducedMotion={reducedMotion}
            active={inView}
            theme={theme}
            onSelect={setSelected}
          />
        </Suspense>
        {selected && (
          <aside className="node-detail bridge-detail" aria-live="polite">
            <button type="button" className="node-detail-close" onClick={() => setSelected(null)}>
              CLOSE <span aria-hidden="true">×</span>
            </button>
            <p className="node-detail-rule">{selected.rule}</p>
            <h3>{selected.flag}</h3>
            <p>{selected.message}</p>
            <p className="node-detail-source">
              {selected.file}:{selected.line} · {selected.status.toUpperCase()}
            </p>
          </aside>
        )}
      </div>
      <p className="illustrative bridge-note">
        Conceptual visualization with illustrative references. Not connected to a live Flagsmith
        scan.
      </p>
    </section>
  );
}
