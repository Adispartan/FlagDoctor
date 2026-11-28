import { ChapterIndicator } from '../components/ChapterIndicator.js';
import { DiagnosticsShowcase } from '../components/DiagnosticsShowcase.js';
import { FinalCTA } from '../components/FinalCTA.js';
import { Footer } from '../components/Footer.js';
import { Hero } from '../components/Hero.js';
import { HorizontalProcess } from '../components/HorizontalProcess.js';
import { BridgeSection } from '../components/BridgeSection.js';
import { Navbar } from '../components/Navbar.js';
import { NetworkOverview } from '../components/NetworkOverview.js';
import { ProblemSection } from '../components/ProblemSection.js';
import { WorkflowSection } from '../components/WorkflowSection.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { useScrollProgress } from '../hooks/useScrollProgress.js';

function Descent({ progress }: { readonly progress: number }) {
  return (
    <section className="descent" aria-label="Entering the diagnostic system">
      <div className="descent-inner">
        <p className="descent-label">DESCENDING INTO THE DIAGNOSTIC SYSTEM</p>
        <div className="descent-track" aria-hidden="true">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <div className="descent-meta">
          <span>REFERENCES</span>
          <span>SNAPSHOT</span>
          <span>FINDINGS</span>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const reducedMotion = useReducedMotion();
  const { ref, progress } = useScrollProgress<HTMLDivElement>();
  const effectiveProgress = reducedMotion ? 0 : progress;

  return (
    <>
      <a className="skip-link" href="#product">
        Skip to content
      </a>
      <Navbar />
      <ChapterIndicator />
      <main id="top">
        <div ref={ref} className="hero-stage">
          <Hero progress={effectiveProgress} reducedMotion={reducedMotion} />
          <Descent progress={effectiveProgress} />
        </div>
        <ProblemSection />
        <HorizontalProcess />
        <DiagnosticsShowcase />
        <BridgeSection reducedMotion={reducedMotion} />
        <NetworkOverview />
        <WorkflowSection reducedMotion={reducedMotion} />
        <FinalCTA />
      </main>
      <Footer />
    </>
  );
}
