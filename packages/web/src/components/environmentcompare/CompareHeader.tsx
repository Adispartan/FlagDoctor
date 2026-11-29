import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';

interface CompareHeaderProps {
  readonly project: string | null;
  readonly environmentCount: number;
}

export function CompareHeader({ project, environmentCount }: CompareHeaderProps) {
  return (
    <header className="ec-header">
      <div className="ec-header-copy">
        <p className="ec-eyebrow">
          <span aria-hidden="true" />
          INTELLIGENCE / ENVIRONMENTS
        </p>
        <h1 className="ec-title">Environment Comparison</h1>
        <p className="ec-lede">
          Compare finding-level evidence from two environment scans and inspect where diagnostics
          diverge.
        </p>
      </div>
      <div className="ec-header-side">
        <div className="ec-context">
          <span>ACTIVE PROJECT</span>
          <strong>{project ?? 'No project available'}</strong>
          <small>
            {environmentCount} {environmentCount === 1 ? 'ENVIRONMENT' : 'ENVIRONMENTS'} WITH SCANS
          </small>
        </div>
        <div className="ec-header-actions">
          <span className="ec-readonly">READ ONLY</span>
          <AnimatedActionButton
            label="New Scan"
            icon={<span aria-hidden="true">→</span>}
            to="/scans/new"
          />
        </div>
      </div>
    </header>
  );
}
