import type { ComparisonState } from '../../services/comparisonService.js';
import { STATE_LABEL } from './helpers.js';

interface CompareFiltersProps {
  readonly query: string;
  readonly state: ComparisonState | 'all';
  readonly rule: string;
  readonly severity: string;
  readonly filePath: string;
  readonly rules: readonly string[];
  readonly matchCount: number;
  readonly totalCount: number;
  readonly onQuery: (value: string) => void;
  readonly onState: (value: ComparisonState | 'all') => void;
  readonly onRule: (value: string) => void;
  readonly onSeverity: (value: string) => void;
  readonly onFilePath: (value: string) => void;
  readonly onClear: () => void;
}

export function CompareFilters({
  query,
  state,
  rule,
  severity,
  filePath,
  rules,
  matchCount,
  totalCount,
  onQuery,
  onState,
  onRule,
  onSeverity,
  onFilePath,
  onClear,
}: CompareFiltersProps) {
  const active =
    query.trim() !== '' ||
    state !== 'all' ||
    rule !== 'all' ||
    severity !== 'all' ||
    filePath.trim() !== '';

  return (
    <div className="ec-filters">
      <label className="ec-field ec-search-field">
        <span>Search</span>
        <input
          type="search"
          value={query}
          placeholder="Flag, file, rule or finding text…"
          onChange={(event) => onQuery(event.target.value)}
          aria-label="Search comparison results"
        />
      </label>
      <label className={state !== 'all' ? 'ec-field ec-field-active' : 'ec-field'}>
        <span>Difference</span>
        <select
          value={state}
          onChange={(event) => onState(event.target.value as ComparisonState | 'all')}
        >
          <option value="all">All differences</option>
          {(Object.keys(STATE_LABEL) as ComparisonState[]).map((value) => (
            <option value={value} key={value}>
              {STATE_LABEL[value]}
            </option>
          ))}
        </select>
      </label>
      <label className={rule !== 'all' ? 'ec-field ec-field-active' : 'ec-field'}>
        <span>Rule</span>
        <select value={rule} onChange={(event) => onRule(event.target.value)}>
          <option value="all">All rules</option>
          {rules.map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className={severity !== 'all' ? 'ec-field ec-field-active' : 'ec-field'}>
        <span>Severity</span>
        <select value={severity} onChange={(event) => onSeverity(event.target.value)}>
          <option value="all">All severities</option>
          {['error', 'warning', 'info'].map((value) => (
            <option value={value} key={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className={filePath.trim() !== '' ? 'ec-field ec-field-active' : 'ec-field'}>
        <span>File path</span>
        <input
          type="search"
          value={filePath}
          placeholder="src/checkout.ts"
          onChange={(event) => onFilePath(event.target.value)}
          aria-label="Filter by file path"
        />
      </label>
      <div className="ec-filter-foot">
        <span>
          {matchCount} of {totalCount} results
        </span>
        <button type="button" className="ec-clear" onClick={onClear} disabled={!active}>
          Clear all filters
        </button>
      </div>
    </div>
  );
}
