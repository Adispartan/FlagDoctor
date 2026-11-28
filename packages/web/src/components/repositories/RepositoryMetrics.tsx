import type { RepositoryView } from '../../services/repositoryService.js';
import { providerOf, repositoryMetrics, share } from './helpers.js';

interface RepositoryMetricsProps {
  readonly repositories: readonly RepositoryView[];
}

function MetricIcon({ kind }: { readonly kind: 'total' | 'scan' | 'findings' | 'attention' }) {
  const paths: Record<typeof kind, string> = {
    total: 'M3 5.5h14M3 10h14M3 14.5h9',
    scan: 'M4 4h12v12H4zM7 8h6M7 12h4',
    findings: 'M10 3 2.5 16.5h15zM10 8v4M10 14.2v.2',
    attention: 'M10 3 18 17H2zM10 8v4M10 14.2v.2',
  };
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`repo-metric-icon repo-icon-${kind}`}>
      <path
        d={paths[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RepositoryMetrics({ repositories }: RepositoryMetricsProps) {
  const metrics = repositoryMetrics(repositories);
  const providers = {
    github: repositories.filter((repo) => providerOf(repo) === 'github').length,
    gitlab: repositories.filter((repo) => providerOf(repo) === 'gitlab').length,
    local: repositories.filter((repo) => providerOf(repo) === 'local').length,
  };

  return (
    <section className="repo-section" aria-label="Repository summary">
      <div className="repo-section-head">
        <div>
          <p className="repo-kicker">OVERVIEW</p>
          <h2>Connected codebase health</h2>
        </div>
        <span className="repo-section-note">Derived from saved codebases and real scans</span>
      </div>
      <div className="repo-metrics">
        <article className="repo-metric">
          <div className="repo-metric-top">
            <span>CONNECTED CODEBASES</span>
            <MetricIcon kind="total" />
          </div>
          <strong className="repo-metric-value">{metrics.total}</strong>
          <div className="repo-meter" aria-hidden="true">
            <span
              className="repo-meter-github"
              style={{ width: `${share(providers.github, metrics.total)}%` }}
            />
            <span
              className="repo-meter-gitlab"
              style={{ width: `${share(providers.gitlab, metrics.total)}%` }}
            />
            <span
              className="repo-meter-local"
              style={{ width: `${share(providers.local, metrics.total)}%` }}
            />
          </div>
          <p className="repo-metric-foot">
            {providers.github} GitHub · {providers.gitlab} GitLab · {providers.local} local
          </p>
        </article>

        <article className="repo-metric">
          <div className="repo-metric-top">
            <span>WITH SCAN ACTIVITY</span>
            <MetricIcon kind="scan" />
          </div>
          <strong className="repo-metric-value">{metrics.withActivity}</strong>
          <div className="repo-meter" aria-hidden="true">
            <span
              className="repo-meter-accent"
              style={{ width: `${share(metrics.withActivity, metrics.total)}%` }}
            />
          </div>
          <p className="repo-metric-foot">Repositories with at least one synced report</p>
        </article>

        <article className="repo-metric">
          <div className="repo-metric-top">
            <span>WITH FINDINGS</span>
            <MetricIcon kind="findings" />
          </div>
          <strong className="repo-metric-value">{metrics.withFindings}</strong>
          <div className="repo-meter" aria-hidden="true">
            <span
              className="repo-meter-danger"
              style={{ width: `${share(metrics.withFindings, metrics.total)}%` }}
            />
          </div>
          <p className="repo-metric-foot">Derived from report finding totals</p>
        </article>

        <article className="repo-metric repo-metric-attention">
          <div className="repo-metric-top">
            <span>NEEDS ATTENTION</span>
            <MetricIcon kind="attention" />
          </div>
          <strong className="repo-metric-value">{metrics.needsAttention}</strong>
          <div className="repo-meter" aria-hidden="true">
            <span
              className="repo-meter-warning"
              style={{ width: `${share(metrics.needsAttention, metrics.total)}%` }}
            />
          </div>
          <p className="repo-metric-foot">Scanned but latest result is partial or failed</p>
        </article>
      </div>
    </section>
  );
}
