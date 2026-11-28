import type { FlagDependency } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';
import type { GalaxyLayoutMode, GalaxyNode, RelationToggles } from './galaxy.js';

interface RadarControlsProps {
  readonly scans: readonly StoredScan[];
  readonly scanId: string | null;
  readonly dependencies: readonly FlagDependency[];
  readonly query: string;
  readonly status: FlagDependency['status'] | 'all';
  readonly focus: string;
  readonly layout: GalaxyLayoutMode;
  readonly view: 'graph' | 'list';
  readonly relations: RelationToggles;
  readonly relationCounts: Record<keyof RelationToggles, number>;
  readonly searchResults: readonly GalaxyNode[];
  readonly matchCount: number;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly hiddenCount: number;
  readonly onScan: (id: string) => void;
  readonly onQuery: (value: string) => void;
  readonly onStatus: (value: FlagDependency['status'] | 'all') => void;
  readonly onFocus: (value: string) => void;
  readonly onLayout: (value: GalaxyLayoutMode) => void;
  readonly onView: (value: 'graph' | 'list') => void;
  readonly onToggleRelation: (key: keyof RelationToggles) => void;
  readonly onPickResult: (node: GalaxyNode) => void;
  readonly onClearFilters: () => void;
}

const STATUS_LABEL: Record<FlagDependency['status'], string> = {
  matched: 'Matched',
  missing: 'Missing',
  archived: 'Archived',
  dynamic: 'Dynamic',
  unknown: 'Unknown',
};

const RELATION_LABEL: Record<keyof RelationToggles, string> = {
  direct: 'Direct references',
  calls: 'Callers / callees',
  shared: 'Shared files',
  inferred: 'Inferred (name only)',
};

export function RadarControls({
  scans,
  scanId,
  dependencies,
  query,
  status,
  focus,
  layout,
  view,
  relations,
  relationCounts,
  searchResults,
  matchCount,
  nodeCount,
  edgeCount,
  hiddenCount,
  onScan,
  onQuery,
  onStatus,
  onFocus,
  onLayout,
  onView,
  onToggleRelation,
  onPickResult,
  onClearFilters,
}: RadarControlsProps) {
  const filtersActive = query.trim() !== '' || status !== 'all' || focus !== '';

  return (
    <section className="fr-controls" aria-label="Graph controls">
      <div className="fr-control-row">
        <label className="fr-field fr-scan-field">
          <span>Scan</span>
          <select value={scanId ?? ''} onChange={(event) => onScan(event.target.value)}>
            {scans.map((scan) => (
              <option value={scan.id} key={scan.id}>
                {scan.report.environment} · {new Date(scan.importedAt).toLocaleString()}
              </option>
            ))}
          </select>
        </label>

        <label className="fr-field fr-search-field">
          <span>Search the network</span>
          <div className="fr-search">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              placeholder="Flag, file, class, function or SDK method…"
              onChange={(event) => onQuery(event.target.value)}
              aria-label="Search graph entities"
            />
            {query && (
              <button type="button" onClick={() => onQuery('')} aria-label="Clear search">
                ×
              </button>
            )}
          </div>
          {query.trim() !== '' && (
            <div className="fr-search-results" role="listbox">
              {searchResults.length === 0 ? (
                <p>No matching entities</p>
              ) : (
                searchResults.map((node) => (
                  <button
                    type="button"
                    role="option"
                    aria-selected={false}
                    key={node.id}
                    onClick={() => onPickResult(node)}
                  >
                    <span className={`fr-result-kind fr-result-${node.kind}`}>{node.kind}</span>
                    <strong>{node.label}</strong>
                    <small>{node.sublabel}</small>
                  </button>
                ))
              )}
            </div>
          )}
        </label>

        <label className={status !== 'all' ? 'fr-field fr-field-active' : 'fr-field'}>
          <span>Status</span>
          <select
            value={status}
            onChange={(event) => onStatus(event.target.value as FlagDependency['status'] | 'all')}
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_LABEL) as Array<FlagDependency['status']>).map((value) => (
              <option value={value} key={value}>
                {STATUS_LABEL[value]}
              </option>
            ))}
          </select>
        </label>

        <label className={focus ? 'fr-field fr-field-active' : 'fr-field'}>
          <span>Focus flag</span>
          <select value={focus} onChange={(event) => onFocus(event.target.value)}>
            <option value="">None</option>
            {dependencies.map((dependency) => (
              <option value={dependency.flagKey} key={dependency.flagKey}>
                {dependency.flagName ?? 'unresolved reference'}
              </option>
            ))}
          </select>
        </label>

        <label className={layout !== 'network' ? 'fr-field fr-field-active' : 'fr-field'}>
          <span>Layout</span>
          <select
            value={layout}
            onChange={(event) => onLayout(event.target.value as GalaxyLayoutMode)}
          >
            <option value="network">Network</option>
            <option value="radial">Radial</option>
            <option value="hierarchical">Hierarchical</option>
          </select>
        </label>
      </div>

      <div className="fr-control-row fr-control-row-secondary">
        <div className="fr-relation-filters" aria-label="Relationship filters">
          {(Object.keys(RELATION_LABEL) as Array<keyof RelationToggles>).map((key) => (
            <button
              key={key}
              type="button"
              className={relations[key] ? 'fr-kind fr-kind-on' : 'fr-kind'}
              aria-pressed={relations[key]}
              onClick={() => onToggleRelation(key)}
              title={`${relations[key] ? 'Hide' : 'Show'} ${RELATION_LABEL[key]}`}
            >
              <span>{RELATION_LABEL[key]}</span>
              <small>{relationCounts[key]}</small>
            </button>
          ))}
        </div>

        <div className="fr-view-toggle" role="tablist" aria-label="View">
          {(['graph', 'list'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={view === value}
              className={view === value ? 'fr-view fr-view-active' : 'fr-view'}
              onClick={() => onView(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div className="fr-control-summary">
        <span>
          {matchCount} flags · {nodeCount} visible nodes · {edgeCount} links · {hiddenCount} hidden
        </span>
        {filtersActive && (
          <button type="button" className="fr-link-button" onClick={onClearFilters}>
            Clear filters
          </button>
        )}
      </div>
    </section>
  );
}
