import { Link } from 'react-router-dom';

interface ScanHistoryHeaderProps {
  readonly projectName: string | null;
  readonly total: number;
}

export function ScanHistoryHeader({ projectName, total }: ScanHistoryHeaderProps) {
  return (
    <header className="sh-header">
      <div className="sh-header-copy">
        <p className="sh-eyebrow">
          <span aria-hidden="true" />
          WORKSPACE / ACTIVITY
        </p>
        <h1 className="sh-title">Scan History</h1>
        <p className="sh-lede">
          Every report saved for this project — find a run by repository, environment, flag, rule or
          file, then reopen its evidence.
        </p>
      </div>
      <div className="sh-header-side">
        <div className="sh-context">
          <span>ACTIVE PROJECT</span>
          <strong>{projectName ?? 'No project selected'}</strong>
          <small>
            {total} {total === 1 ? 'REPORT' : 'REPORTS'} AVAILABLE
          </small>
        </div>
        <Link className="button button-primary" to="/scans/new">
          New Scan <span aria-hidden="true">→</span>
        </Link>
      </div>
    </header>
  );
}
