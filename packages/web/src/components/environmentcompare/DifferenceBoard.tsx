import type { EnrichedRow } from './helpers.js';
import { STATE_LABEL, stateTone } from './helpers.js';

interface DifferenceBoardProps {
  readonly rows: readonly EnrichedRow[];
  readonly first: string;
  readonly second: string;
  readonly onSelect: (row: EnrichedRow) => void;
}

export function DifferenceBoard({ rows, first, second, onSelect }: DifferenceBoardProps) {
  return (
    <section className="ec-section ec-board" aria-label="Difference results">
      <div className="ec-section-head">
        <div>
          <p className="ec-kicker">DIFFERENCES</p>
          <h2>Finding-level comparison</h2>
        </div>
        <span className="ec-section-note">
          Left: {first} · Right: {second}
        </span>
      </div>
      <div className="ec-board-head" aria-hidden="true">
        <span>FLAG</span>
        <span>{first.toUpperCase()}</span>
        <span>CLASSIFICATION</span>
        <span>{second.toUpperCase()}</span>
        <span />
      </div>
      <div className="ec-board-list">
        {rows.map((row) => (
          <article className="ec-row" key={row.flagName}>
            <div className="ec-row-flag">
              <strong>{row.flagName}</strong>
              <small>{row.filePaths[0] ?? 'No source location in reports'}</small>
            </div>
            <div className="ec-row-side">
              <span
                className={`ec-presence ${row.first === 'present' ? 'ec-present' : 'ec-absent'}`}
              >
                {row.first === 'present' ? 'Finding present' : 'No finding'}
              </span>
              {row.firstRule && (
                <small>
                  {row.firstRule} · {row.firstSeverity ?? 'unknown'}
                </small>
              )}
            </div>
            <div className="ec-row-state">
              <span className={`ec-state ec-tone-${stateTone(row.state)}`}>
                {STATE_LABEL[row.state]}
              </span>
            </div>
            <div className="ec-row-side">
              <span
                className={`ec-presence ${row.second === 'present' ? 'ec-present' : 'ec-absent'}`}
              >
                {row.second === 'present' ? 'Finding present' : 'No finding'}
              </span>
              {row.secondRule && (
                <small>
                  {row.secondRule} · {row.secondSeverity ?? 'unknown'}
                </small>
              )}
            </div>
            <div className="ec-row-action">
              <button type="button" className="ec-detail-button" onClick={() => onSelect(row)}>
                Details →
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
