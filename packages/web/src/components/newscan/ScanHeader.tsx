import { Link } from 'react-router-dom';

interface ScanHeaderProps {
  readonly projectName: string | null;
  readonly environment: string | null;
}

export function ScanHeader({ projectName, environment }: ScanHeaderProps) {
  return (
    <header className="ns-header">
      <div className="ns-header-copy">
        <p className="ns-eyebrow">
          <span aria-hidden="true" />
          WORKSPACE / SCAN LAUNCH
        </p>
        <h1 className="ns-title">New Scan</h1>
        <p className="ns-lede">
          Choose a connected codebase and an explicitly mapped environment, then start a real scan
          or run the CLI locally.
        </p>
      </div>
      <div className="ns-header-side">
        <div className="ns-context">
          <span>ACTIVE PROJECT</span>
          <strong>{projectName ?? 'No project selected'}</strong>
          {environment && <small>DEFAULT ALIAS · {environment}</small>}
        </div>
        <Link className="button button-ghost" to="/scans">
          Scan history →
        </Link>
      </div>
    </header>
  );
}
