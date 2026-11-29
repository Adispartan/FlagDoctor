import { Link } from 'react-router-dom';
import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';
import type { RepositoryView } from '../../services/repositoryService.js';
import { formatTime, providerOf, sourcePath } from './helpers.js';
import { LanguageTags, ProviderMark, StatusPill } from './RepositoryBits.js';

interface RepositoryDetailsDrawerProps {
  readonly repository: RepositoryView;
  readonly confirming: boolean;
  readonly removing: boolean;
  readonly removalError: string | null;
  readonly onClose: () => void;
  readonly onConfirmChange: (value: boolean) => void;
  readonly onRemove: () => void;
}

export function RepositoryDetailsDrawer({
  repository,
  confirming,
  removing,
  removalError,
  onClose,
  onConfirmChange,
  onRemove,
}: RepositoryDetailsDrawerProps) {
  return (
    <div className="repo-overlay" onClick={onClose} role="presentation">
      <aside className="repo-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="repo-drawer-head">
          <ProviderMark provider={providerOf(repository)} />
          <div className="repo-drawer-title">
            <p>REPOSITORY DETAILS</p>
            <h2>{repository.name}</h2>
          </div>
          <button type="button" className="repo-close" onClick={onClose} aria-label="Close details">
            ×
          </button>
        </div>

        <div className="repo-drawer-summary">
          <div>
            <span>FINDINGS</span>
            <strong className={repository.findings > 0 ? 'repo-alert-value' : ''}>
              {repository.findings}
            </strong>
          </div>
          <div>
            <span>LAST SCAN</span>
            <strong>{formatTime(repository.lastScanAt)}</strong>
          </div>
          <div>
            <span>STATUS</span>
            <StatusPill status={repository.latestStatus} />
          </div>
        </div>

        <section className="repo-drawer-section">
          <h3>Connection</h3>
          <div className="repo-meta-line">
            <span>SOURCE</span>
            <strong>{sourcePath(repository)}</strong>
          </div>
          <div className="repo-meta-line">
            <span>ORIGIN</span>
            <strong>
              {repository.origin === 'registration' ? 'Registered codebase' : 'Derived from scan'}
            </strong>
          </div>
          <div className="repo-meta-line">
            <span>ENVIRONMENT</span>
            <strong>{repository.environment || 'Not recorded'}</strong>
          </div>
          <div className="repo-meta-line">
            <span>LANGUAGES</span>
            <LanguageTags languages={repository.languages} />
          </div>
        </section>

        <section className="repo-drawer-section">
          <h3>Explore</h3>
          <div className="repo-drawer-actions">
            <AnimatedActionButton label="Scan history" to="/scans" />
            <Link
              className="button button-ghost"
              to={`/flag-radar?repo=${encodeURIComponent(repository.name)}`}
            >
              FlagRadar
            </Link>
            {repository.scanId && (
              <Link className="button button-primary" to={`/scans/${repository.scanId}`}>
                Latest results
              </Link>
            )}
          </div>
        </section>

        {repository.origin === 'registration' && (
          <section className="repo-danger-zone">
            <h3>Remove codebase</h3>
            {confirming ? (
              <>
                <p>
                  Remove <strong>{repository.name}</strong> from this project? The registration is
                  deleted; source files are never touched.
                </p>
                {removalError && (
                  <p className="repo-inline-error" role="alert">
                    {removalError}
                  </p>
                )}
                <div className="repo-danger-actions">
                  <button
                    type="button"
                    className="button button-danger"
                    disabled={removing}
                    onClick={onRemove}
                  >
                    {removing ? 'Removing…' : 'Confirm removal'}
                  </button>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => onConfirmChange(false)}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>This codebase stays on disk. Only its connection to this project is removed.</p>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => onConfirmChange(true)}
                >
                  Remove codebase
                </button>
              </>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
