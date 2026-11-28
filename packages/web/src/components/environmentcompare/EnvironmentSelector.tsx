import type { EnvironmentScanInfo } from './helpers.js';
import { formatScanTime } from './helpers.js';

interface EnvironmentSelectorProps {
  readonly environments: readonly string[];
  readonly first: string;
  readonly second: string;
  readonly firstInfo: EnvironmentScanInfo | null;
  readonly secondInfo: EnvironmentScanInfo | null;
  readonly firstTarget: string | null;
  readonly secondTarget: string | null;
  readonly onFirst: (value: string) => void;
  readonly onSecond: (value: string) => void;
  readonly onSwap: () => void;
  readonly onCompare: () => void;
}

function Panel({
  side,
  value,
  environments,
  info,
  target,
  onChange,
}: {
  readonly side: 'A' | 'B';
  readonly value: string;
  readonly environments: readonly string[];
  readonly info: EnvironmentScanInfo | null;
  readonly target: string | null;
  readonly onChange: (value: string) => void;
}) {
  return (
    <section className={`ec-env-panel ec-env-${side.toLowerCase()}`}>
      <div className="ec-env-head">
        <span className="ec-env-side">ENVIRONMENT {side}</span>
        <span className="ec-env-alias">{value || 'Not selected'}</span>
      </div>
      <label className="ec-field">
        <span>Environment alias</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose an environment…</option>
          {environments.map((environment) => (
            <option value={environment} key={environment}>
              {environment}
            </option>
          ))}
        </select>
      </label>
      <div className="ec-env-meta">
        <div>
          <span>FLAGSMITH TARGET</span>
          <strong>{target ?? 'No explicit mapping available'}</strong>
        </div>
        <div>
          <span>LATEST SCAN</span>
          <strong>
            {info?.latest ? formatScanTime(info.latest.importedAt) : 'No scan available'}
          </strong>
        </div>
        <div>
          <span>SCANS</span>
          <strong>{info?.total ?? 0}</strong>
        </div>
      </div>
      <div className="ec-env-status">
        {info ? (
          <>
            <span className="ec-chip ec-chip-completed">{info.completed} completed</span>
            {info.partial > 0 && (
              <span className="ec-chip ec-chip-partial">{info.partial} partial</span>
            )}
            {info.failed > 0 && (
              <span className="ec-chip ec-chip-failed">{info.failed} failed</span>
            )}
            {!info.comparable && <span className="ec-chip ec-chip-failed">No completed scan</span>}
          </>
        ) : (
          <span className="ec-chip">No usable scan</span>
        )}
      </div>
    </section>
  );
}

export function EnvironmentSelector({
  environments,
  first,
  second,
  firstInfo,
  secondInfo,
  firstTarget,
  secondTarget,
  onFirst,
  onSecond,
  onSwap,
  onCompare,
}: EnvironmentSelectorProps) {
  const same = Boolean(first && second && first === second);
  const valid = Boolean(first && second && !same);

  return (
    <section className="ec-section ec-selector" aria-label="Environment selection">
      <div className="ec-section-head">
        <div>
          <p className="ec-kicker">SELECTION</p>
          <h2>Environments to compare</h2>
        </div>
        <button
          type="button"
          className="button button-ghost"
          onClick={onSwap}
          disabled={!first || !second}
        >
          ⇄ Swap
        </button>
      </div>
      <div className="ec-selector-grid">
        <Panel
          side="A"
          value={first}
          environments={environments}
          info={firstInfo}
          target={firstTarget}
          onChange={onFirst}
        />
        <div className="ec-versus" aria-hidden="true">
          <span>VS</span>
        </div>
        <Panel
          side="B"
          value={second}
          environments={environments}
          info={secondInfo}
          target={secondTarget}
          onChange={onSecond}
        />
      </div>
      {same && (
        <p className="ec-validation" role="alert">
          Choose two different environments. Comparing an environment with itself cannot reveal
          differences.
        </p>
      )}
      <div className="ec-compare-action">
        <button
          type="button"
          className="button button-primary"
          disabled={!valid}
          onClick={onCompare}
        >
          Compare environments →
        </button>
        <span className="ec-muted">Read-only. Nothing is written to Flagsmith.</span>
      </div>
    </section>
  );
}
