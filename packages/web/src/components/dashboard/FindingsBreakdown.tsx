import { Link } from 'react-router-dom';
import type { StoredScan } from '../../services/scanService.js';
import { ruleStats } from './metrics.js';

interface FindingsBreakdownProps {
  readonly scans: readonly StoredScan[];
}

export function FindingsBreakdown({ scans }: FindingsBreakdownProps) {
  const stats = ruleStats(scans);
  const total = stats.reduce((sum, item) => sum + item.count, 0);
  const largest = Math.max(1, ...stats.map((item) => item.count));

  return (
    <section className="dash-section" aria-label="Findings breakdown">
      <div className="dash-section-head">
        <div>
          <p className="dash-kicker">DIAGNOSTICS</p>
          <h2>Findings breakdown</h2>
        </div>
        <span className="dash-section-note">
          {total} finding{total === 1 ? '' : 's'} across {scans.length} report
          {scans.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="dash-rule-list">
        {stats.map((rule) => (
          <div className="dash-rule-row" key={rule.id}>
            <span className={`dash-rule-code dash-rule-${rule.tone}`}>{rule.id}</span>
            <div className="dash-rule-body">
              <div className="dash-rule-line">
                <strong>{rule.label}</strong>
                <span>{rule.description}</span>
              </div>
              <div className="dash-rule-track" aria-hidden="true">
                <span
                  className={`dash-rule-fill dash-rule-${rule.tone}`}
                  style={{ width: `${(rule.count / largest) * 100}%` }}
                />
              </div>
            </div>
            <strong className="dash-rule-count">{rule.count}</strong>
            {rule.scanId ? (
              <Link className="dash-rule-link" to={`/scans/${rule.scanId}`}>
                View scan →
              </Link>
            ) : (
              <span className="dash-rule-empty">No findings</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
