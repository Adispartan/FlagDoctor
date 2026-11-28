import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const panels = [
  {
    id: '01',
    title: 'Start with the source.',
    tag: 'SCAN',
    body: 'JavaScript, TypeScript, and Java files are filtered, parsed, and reduced to flag references.',
    visual: 'scan' as const,
  },
  {
    id: '02',
    title: 'Check against reality.',
    tag: 'COMPARE',
    body: 'Each reference is compared with the feature map from a selected Flagsmith environment.',
    visual: 'compare' as const,
  },
  {
    id: '03',
    title: 'Turn uncertainty into findings.',
    tag: 'DIAGNOSE',
    body: 'Four deterministic rules produce evidence-backed findings with exact source locations.',
    visual: 'diagnose' as const,
  },
];

export function HorizontalProcess() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLSpanElement | null>(null);
  const counterRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;

    const media = gsap.matchMedia();
    media.add('(min-width: 901px) and (prefers-reduced-motion: no-preference)', () => {
      const context = gsap.context(() => {
        const distance = (): number => Math.max(0, track.scrollWidth - section.clientWidth);
        gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: () => `+=${distance() + window.innerHeight * 0.35}`,
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (progressRef.current) {
                progressRef.current.style.transform = `scaleX(${self.progress})`;
              }
              const active = Math.min(panels.length - 1, Math.floor(self.progress * panels.length));
              if (counterRef.current) counterRef.current.textContent = `0${active + 1} / 03`;
              track.querySelectorAll('.h-panel').forEach((panel, index) => {
                panel.classList.toggle('panel-active', index === active);
              });
            },
          },
        });
      }, section);
      return () => context.revert();
    });

    ScrollTrigger.refresh();
    return () => media.revert();
  }, []);

  return (
    <section className="horizontal-process" id="how-it-works" ref={sectionRef}>
      <div className="horizontal-head">
        <p className="section-index">03 / THE PROCESS</p>
        <h2>From source code to signal.</h2>
        <div className="horizontal-progress" aria-hidden="true">
          <span ref={counterRef}>01 / 03</span>
          <i>
            <span ref={progressRef} />
          </i>
        </div>
      </div>

      <div className="horizontal-viewport">
        <div className="horizontal-track" ref={trackRef}>
          {panels.map((panel, index) => (
            <article className={`h-panel ${index === 0 ? 'panel-active' : ''}`} key={panel.id}>
              <p className="h-panel-id">
                STAGE {panel.id} / {panel.tag}
              </p>
              <h3>{panel.title}</h3>
              <p className="h-panel-body">{panel.body}</p>
              <div className="h-visual" aria-hidden="true">
                {panel.visual === 'scan' && (
                  <div className="h-code">
                    <span className="h-file">checkout.ts</span>
                    <span className="h-line">
                      import flagsmith from &quot;@flagsmith/flagsmith&quot;;
                    </span>
                    <span className="h-line highlight">
                      if (flagsmith.hasFeature(&quot;new_checkout&quot;))
                    </span>
                    <span className="h-line">{'  enableCheckout();'}</span>
                    <span className="h-cursor" />
                  </div>
                )}
                {panel.visual === 'compare' && (
                  <div className="h-compare">
                    <div className="h-col">
                      <span>SOURCE REFERENCES</span>
                      <b>new_checkout</b>
                      <b>font_size</b>
                      <b>legacy_banner</b>
                    </div>
                    <div className="h-bridge">
                      <i className="h-connection ok" />
                      <i className="h-connection warn" />
                      <i className="h-connection missing" />
                    </div>
                    <div className="h-col">
                      <span>ENVIRONMENT SNAPSHOT</span>
                      <b className="ok">new_checkout</b>
                      <b className="warn">font_size</b>
                      <b className="missing">— absent —</b>
                    </div>
                  </div>
                )}
                {panel.visual === 'diagnose' && (
                  <div className="h-findings">
                    <span className="h-finding error">FD001 · MISSING · src/checkout.ts:3</span>
                    <span className="h-finding error">FD002 · ARCHIVED · src/ui.ts:8</span>
                    <span className="h-finding warning">FD004 · TYPE · src/theme.ts:2</span>
                    <span className="h-finding info">FD006 · DYNAMIC · src/runtime.ts:4</span>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
      <p className="horizontal-hint">SCROLL TO ADVANCE · SCROLL UP TO REVERSE</p>
    </section>
  );
}
