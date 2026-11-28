import { LINKS } from '../data.js';

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-brand">
        <span className="footer-mark" aria-hidden="true" />
        <div>
          <strong>FlagDoctor</strong>
          <p>Feature flag intelligence for Flagsmith codebases.</p>
        </div>
      </div>
      <nav aria-label="Footer navigation">
        <a href="#product">Product</a>
        <a href="#how-it-works">How it works</a>
        <a href="#diagnostics">Diagnostics</a>
        <a href={LINKS.github} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href={LINKS.docs} target="_blank" rel="noreferrer">
          Docs
        </a>
        <a href={LINKS.phaseSpec} target="_blank" rel="noreferrer">
          Spec
        </a>
      </nav>
      <p className="footer-meta">
        Built for developers who ship with flags. No telemetry. Read-only scans.
      </p>
    </footer>
  );
}
