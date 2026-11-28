import { Link } from 'react-router-dom';
import type { RepositoryView } from '../../services/repositoryService.js';
import { formatTime, sourcePath } from './helpers.js';
import { LanguageTags, RepositoryIdentity, StatusPill } from './RepositoryBits.js';

interface RepositoryListProps {
  readonly repositories: readonly RepositoryView[];
  readonly onSelect: (repository: RepositoryView) => void;
}

export function RepositoryList({ repositories, onSelect }: RepositoryListProps) {
  return (
    <section className="repo-section" aria-label="Repository listing">
      <div className="repo-section-head">
        <div>
          <p className="repo-kicker">CODEBASES</p>
          <h2>Repositories</h2>
        </div>
        <span className="repo-section-note">Select a repository to inspect its connections</span>
      </div>

      <div className="repo-list">
        {repositories.map((repository) => (
          <article className="repo-row" key={repository.id}>
            <button
              type="button"
              className="repo-row-identity"
              onClick={() => onSelect(repository)}
              aria-label={`Open details for ${repository.name}`}
            >
              <RepositoryIdentity repository={repository} />
            </button>

            <div className="repo-row-source" data-label="SOURCE">
              <span>{sourcePath(repository)}</span>
              <small>
                {repository.origin === 'registration' ? 'Registered codebase' : 'From scan report'}
              </small>
            </div>

            <div className="repo-row-languages" data-label="LANGUAGES">
              <LanguageTags languages={repository.languages} />
            </div>

            <div className="repo-row-scan" data-label="LAST SCAN">
              <strong>{formatTime(repository.lastScanAt)}</strong>
              <StatusPill status={repository.latestStatus} />
            </div>

            <div className="repo-row-findings" data-label="FINDINGS">
              <span
                className={
                  repository.findings > 0
                    ? 'repo-findings-value repo-has-findings'
                    : 'repo-findings-value'
                }
              >
                {repository.findings}
              </span>
              <small>findings</small>
            </div>

            <div className="repo-row-actions">
              <Link className="repo-action" to="/scans/new">
                New scan →
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
