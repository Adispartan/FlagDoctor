interface RepositoryFiltersProps {
  readonly query: string;
  readonly status: string;
  readonly language: string;
  readonly sort: string;
  readonly languages: readonly string[];
  readonly matchCount: number;
  readonly totalCount: number;
  readonly onQuery: (value: string) => void;
  readonly onStatus: (value: string) => void;
  readonly onLanguage: (value: string) => void;
  readonly onSort: (value: string) => void;
  readonly onClear: () => void;
}

export function RepositoryFilters({
  query,
  status,
  language,
  sort,
  languages,
  matchCount,
  totalCount,
  onQuery,
  onStatus,
  onLanguage,
  onSort,
  onClear,
}: RepositoryFiltersProps) {
  return (
    <div className="repo-toolbar">
      <label className="repo-search">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          placeholder="Search name, source or flag…"
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Search repositories"
        />
      </label>

      <label className={status !== 'all' ? 'repo-filter repo-filter-active' : 'repo-filter'}>
        <span>Status</span>
        <select value={status} onChange={(event) => onStatus(event.target.value)}>
          <option value="all">All statuses</option>
          {['completed', 'partial', 'failed', 'none'].map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <label className={language !== 'all' ? 'repo-filter repo-filter-active' : 'repo-filter'}>
        <span>Language</span>
        <select value={language} onChange={(event) => onLanguage(event.target.value)}>
          <option value="all">All languages</option>
          {languages.map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <label className={sort !== 'recent' ? 'repo-filter repo-filter-active' : 'repo-filter'}>
        <span>Sort</span>
        <select value={sort} onChange={(event) => onSort(event.target.value)}>
          <option value="recent">Recently scanned</option>
          <option value="name">Alphabetical</option>
        </select>
      </label>

      <div className="repo-toolbar-foot">
        <span className="repo-result-count">
          {matchCount} of {totalCount} codebases
        </span>
        <button type="button" className="repo-clear" onClick={onClear}>
          Clear filters
        </button>
      </div>
    </div>
  );
}
