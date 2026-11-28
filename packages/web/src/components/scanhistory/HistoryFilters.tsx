import type { SortMode, StatusFilter } from './helpers.js';

interface HistoryFiltersProps {
  readonly query: string;
  readonly status: StatusFilter;
  readonly environment: string;
  readonly sort: SortMode;
  readonly environments: readonly string[];
  readonly matchCount: number;
  readonly totalCount: number;
  readonly onQuery: (value: string) => void;
  readonly onStatus: (value: StatusFilter) => void;
  readonly onEnvironment: (value: string) => void;
  readonly onSort: (value: SortMode) => void;
  readonly onClear: () => void;
}

export function HistoryFilters({
  query,
  status,
  environment,
  sort,
  environments,
  matchCount,
  totalCount,
  onQuery,
  onStatus,
  onEnvironment,
  onSort,
  onClear,
}: HistoryFiltersProps) {
  const active = query.trim() !== '' || status !== 'all' || environment !== 'all';

  return (
    <div className="sh-toolbar">
      <label className="sh-search">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          placeholder="Search scans, repositories, flags, rules or file paths…"
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Search scan history"
        />
        {query && (
          <button type="button" onClick={() => onQuery('')} aria-label="Clear search">
            ×
          </button>
        )}
      </label>

      <label className={status !== 'all' ? 'sh-filter sh-filter-active' : 'sh-filter'}>
        <span>Status</span>
        <select value={status} onChange={(event) => onStatus(event.target.value as StatusFilter)}>
          <option value="all">All statuses</option>
          {['completed', 'partial', 'failed'].map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <label className={environment !== 'all' ? 'sh-filter sh-filter-active' : 'sh-filter'}>
        <span>Environment</span>
        <select value={environment} onChange={(event) => onEnvironment(event.target.value)}>
          <option value="all">All environments</option>
          {environments.map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>

      <label className={sort !== 'recent' ? 'sh-filter sh-filter-active' : 'sh-filter'}>
        <span>Sort</span>
        <select value={sort} onChange={(event) => onSort(event.target.value as SortMode)}>
          <option value="recent">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="findings">Most findings</option>
          <option value="status">By status</option>
        </select>
      </label>

      <div className="sh-toolbar-foot">
        <span className="sh-count">
          {matchCount} of {totalCount} reports
          {active ? ' matching filters' : ''}
        </span>
        <button type="button" className="sh-clear" onClick={onClear} disabled={!active}>
          Clear all filters
        </button>
      </div>
    </div>
  );
}
