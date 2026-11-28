import type { RepositoryView } from '../../services/repositoryService.js';
import { providerOf, splitFullName } from './helpers.js';
import type { RepositoryProvider } from './helpers.js';

const PROVIDER_LABEL: Record<RepositoryProvider, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  local: 'Local directory',
  scan: 'From scan report',
};

export function ProviderMark({
  provider,
  compact = false,
}: {
  readonly provider: RepositoryProvider;
  readonly compact?: boolean;
}) {
  const label =
    provider === 'github'
      ? 'GH'
      : provider === 'gitlab'
        ? 'GL'
        : provider === 'local'
          ? 'LF'
          : 'SC';
  return (
    <span
      className={`repo-provider repo-provider-${provider}${compact ? ' repo-provider-compact' : ''}`}
      title={PROVIDER_LABEL[provider]}
      aria-label={PROVIDER_LABEL[provider]}
    >
      {label}
    </span>
  );
}

export function StatusPill({ status }: { readonly status: RepositoryView['latestStatus'] }) {
  if (!status) return <span className="repo-status repo-status-none">Not scanned</span>;
  return (
    <span className={`repo-status repo-status-${status}`}>
      <i aria-hidden="true" />
      {status}
    </span>
  );
}

export function LanguageTags({ languages }: { readonly languages: readonly string[] }) {
  if (languages.length === 0) return <span className="repo-language-empty">No language data</span>;
  return (
    <span className="repo-languages">
      {languages.slice(0, 2).map((language) => (
        <span className="repo-language" key={language}>
          {language}
        </span>
      ))}
      {languages.length > 2 && <span className="repo-language-more">+{languages.length - 2}</span>}
    </span>
  );
}

export function RepositoryIdentity({ repository }: { readonly repository: RepositoryView }) {
  const provider = providerOf(repository);
  const { owner, name } = splitFullName(repository.name);
  return (
    <span className="repo-identity">
      <ProviderMark provider={provider} />
      <span className="repo-identity-text">
        <strong>{name}</strong>
        <small>{owner || PROVIDER_LABEL[provider]}</small>
      </span>
    </span>
  );
}
