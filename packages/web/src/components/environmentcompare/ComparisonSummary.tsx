import type { ComparisonResult, ComparisonState } from '../../services/comparisonService.js';
import type { EnvironmentScanInfo } from './helpers.js';
import { formatScanTime, STATE_EXPLANATION, STATE_LABEL, stateTone } from './helpers.js';

interface ComparisonSummaryProps {
  readonly result: ComparisonResult;
  readonly first: string;
  readonly second: string;
  readonly firstInfo: EnvironmentScanInfo | null;
  readonly secondInfo: EnvironmentScanInfo | null;
}

const STATES: readonly ComparisonState[] = [
  'same',
  'added',
  'missing',
  'changed',
  'archived',
  'unavailable',
];

export function ComparisonSummary({
  result,
  first,
  second,
  firstInfo,
  secondInfo,
}: ComparisonSummaryProps) {
  const total = Math.max(1, ...STATES.map((state) => result.summary[state]));
  return (
    <section className="ec-section ec-summary" aria-label="Comparison summary">
      <div className="ec-section-head">
        <div>
          <p className="ec-kicker">RESULT</p>
          <h2>
            Comparing {first} against {second}
          </h2>
        </div>
        <span className="ec-section-note">
          {firstInfo?.latest ? formatScanTime(firstInfo.latest.importedAt) : 'No timestamp'} ·{' '}
          {secondInfo?.latest ? formatScanTime(secondInfo.latest.importedAt) : 'No timestamp'}
        </span>
      </div>
      <div className="ec-summary-strip">
        {STATES.map((state) => (
          <div
            className={`ec-summary-cell ec-tone-${stateTone(state)}`}
            key={state}
            title={STATE_EXPLANATION[state]}
          >
            <span>{STATE_LABEL[state]}</span>
            <strong>{result.summary[state]}</strong>
          </div>
        ))}
      </div>
      <div className="ec-distribution" aria-hidden="true">
        {STATES.filter((state) => result.summary[state] > 0).map((state) => (
          <i
            key={state}
            className={`ec-dist ec-tone-${stateTone(state)}`}
            style={{ width: `${(result.summary[state] / total) * 100}%` }}
            title={`${STATE_LABEL[state]}: ${result.summary[state]}`}
          />
        ))}
      </div>
      <div className="ec-explanations">
        {STATES.slice(0, 5).map((state) => (
          <div key={state}>
            <strong>{STATE_LABEL[state]}</strong>
            <p>{STATE_EXPLANATION[state]}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
