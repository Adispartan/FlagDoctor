import { PlusButton } from '../ui/PlusButton.js';
import { AnimatedActionButton } from '../ui/AnimatedActionButton.js';

interface RepositoryHeaderProps {
  readonly projectName: string | null;
  readonly environment: string | null;
  readonly onAdd: () => void;
}

export function RepositoryHeader({ projectName, environment, onAdd }: RepositoryHeaderProps) {
  return (
    <header className="repo-header">
      <div className="repo-header-copy">
        <p className="repo-eyebrow">
          <span aria-hidden="true" />
          WORKSPACE / CODEBASES
        </p>
        <h1 className="repo-title">Repositories</h1>
        <p className="repo-lede">
          Codebases connected to this project — source identity, scan health and findings in one
          place.
        </p>
      </div>
      <div className="repo-header-side">
        <div className="repo-context">
          <span>ACTIVE PROJECT</span>
          <strong>{projectName ?? 'No project selected'}</strong>
          {environment && <small>ENVIRONMENT · {environment}</small>}
        </div>
        <AnimatedActionButton
          label="Add Repository"
          icon={<PlusButton ariaLabel="Add repository" decorative />}
          onClick={onAdd}
        />
      </div>
    </header>
  );
}
