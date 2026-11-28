import { Link } from 'react-router-dom';
import type { Finding } from '@flagdoctor/shared-types';
import type { EnrichedRow } from './helpers.js';
import { STATE_EXPLANATION, STATE_LABEL } from './helpers.js';

interface ComparisonDrawerProps {
  readonly row: EnrichedRow;
  readonly first: string;
  readonly second: string;
  readonly note: string;
  readonly firstScanId: string | null;
  readonly secondScanId: string | null;
  readonly onClose: () => void;
}

function Evidence({
  environment,
  finding,
  scanId,
}: {
  readonly environment: string;
  readonly finding: Finding | null;
  readonly scanId: string | null;
}) {
  return (
    <section className="ec-drawer-section">
      <h3>{environment}</h3>
      {finding ? (
        <>
          <div className="ec-meta-line">
            <span>FINDING</span>
            <strong>
              {finding.ruleId} · {finding.severity}
            </strong>
          </div>
          <div className="ec-meta-line">
            <span>LOCATION</span>
            <strong>
              {finding.filePath ?? 'No file'}
              {finding.line ? `:${finding.line}:${finding.column ?? ''}` : ''}
            </strong>
          </div>
          <div className="ec-meta-line">
            <span>MESSAGE</span>
            <strong>{finding.message}</strong>
          </div>
          {finding.suggestion && (
            <div className="ec-meta-line">
              <span>SUGGESTION</span>
              <strong>{finding.suggestion}</strong>
            </div>
          )}
          <div className="ec-meta-line">
            <span>CONFIDENCE / ORIGIN</span>
            <strong>
              {finding.confidence} · {finding.origin}
            </strong>
          </div>
          {scanId && (
            <Link className="ec-link" to={`/scans/${scanId}`}>
              Open source report →
            </Link>
          )}
        </>
      ) : (
        <p className="ec-unavailable">
          No finding-level evidence was available for this environment. This is not the same as a
          clean configuration.
        </p>
      )}
    </section>
  );
}

export function ComparisonDrawer({
  row,
  first,
  second,
  note,
  firstScanId,
  secondScanId,
  onClose,
}: ComparisonDrawerProps) {
  return (
    <div className="ec-overlay" onClick={onClose} role="presentation">
      <aside className="ec-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="ec-drawer-head">
          <div>
            <p>DIFFERENCE DETAIL</p>
            <h2>{row.flagName}</h2>
          </div>
          <button type="button" className="ec-close" onClick={onClose} aria-label="Close details">
            ×
          </button>
        </div>
        <div className="ec-drawer-summary">
          <span
            className={`ec-state ec-tone-${row.state === 'added' ? 'info' : row.state === 'missing' ? 'danger' : row.state === 'archived' ? 'warning' : 'neutral'}`}
          >
            {STATE_LABEL[row.state]}
          </span>
          <p>{STATE_EXPLANATION[row.state]}</p>
        </div>
        <Evidence
          environment={`Environment A · ${first}`}
          finding={row.firstFinding}
          scanId={firstScanId}
        />
        <Evidence
          environment={`Environment B · ${second}`}
          finding={row.secondFinding}
          scanId={secondScanId}
        />
        <section className="ec-drawer-section">
          <h3>Comparison basis</h3>
          <p className="ec-limitation">{note}</p>
          <p className="ec-muted">
            Static findings are evidence from source and the selected snapshot. They are not proof
            of runtime traffic or behaviour.
          </p>
        </section>
      </aside>
    </div>
  );
}
