import { Link } from 'react-router-dom';
import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';

interface DashboardHeaderProps {
  readonly projectName: string | null;
  readonly environment: string | null;
}

export function DashboardHeader({ projectName, environment }: DashboardHeaderProps) {
  return (
    <header className="dash-header">
      <div className="dash-header-copy">
        <p className="dash-eyebrow">
          <span className="dash-pulse" aria-hidden="true" />
          WORKSPACE INTELLIGENCE
        </p>
        <h1 className="dash-title">Dashboard</h1>
        <p className="dash-lede">
          A live view of this project's scans — what was found, where it came from, and what to do
          next.
        </p>
      </div>

      <div className="dash-header-side">
        <div className="dash-context">
          <span className="dash-context-label">ACTIVE PROJECT</span>
          <strong>{projectName ?? 'No project selected'}</strong>
          {environment ? (
            <span className="dash-context-env">ENVIRONMENT · {environment}</span>
          ) : (
            <Link className="dash-context-link" to="/onboarding/project">
              Set up a project →
            </Link>
          )}
        </div>
        <AnimatedActionButton
          label="New Scan"
          icon={<span aria-hidden="true">→</span>}
          to="/scans/new"
          className="dash-new-scan"
        />
      </div>
    </header>
  );
}
