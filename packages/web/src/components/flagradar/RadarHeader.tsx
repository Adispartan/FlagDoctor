import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';

interface RadarHeaderProps {
  readonly project: string | null;
  readonly environment: string | null;
  readonly scanCount: number;
}

export function RadarHeader({ project, environment, scanCount }: RadarHeaderProps) {
  return (
    <header className="fr-header">
      <div className="fr-header-copy">
        <p className="fr-eyebrow">
          <span aria-hidden="true" />
          INTELLIGENCE / FLAGRADAR
        </p>
        <h1 className="fr-title">FlagRadar</h1>
        <p className="fr-lede">
          An interactive map of flags, the code that checks them and the paths that lead there —
          built from static analysis of a real scan.
        </p>
      </div>
      <div className="fr-header-side">
        <div className="fr-context">
          <span>SELECTED CONTEXT</span>
          <strong>{project ?? 'No project in report'}</strong>
          <small>
            {environment ?? 'No environment'} · {scanCount} {scanCount === 1 ? 'SCAN' : 'SCANS'}
          </small>
        </div>
        <AnimatedActionButton
          label="Scan history"
          icon={<span aria-hidden="true">→</span>}
          to="/scans"
        />
      </div>
    </header>
  );
}
