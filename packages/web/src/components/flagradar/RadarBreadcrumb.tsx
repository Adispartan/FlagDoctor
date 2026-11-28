import type { GalaxyNode, ExplorationLevel } from './galaxy.js';

interface RadarBreadcrumbProps {
  readonly level: ExplorationLevel;
  readonly flag: GalaxyNode | null;
  readonly path: readonly GalaxyNode[];
  readonly selected: GalaxyNode | null;
  readonly onOverview: () => void;
  readonly onFlag: () => void;
  readonly onPathNode: (node: GalaxyNode) => void;
}

const LEVEL_LABEL: Record<ExplorationLevel, string> = {
  landscape: 'Flag landscape',
  focus: 'Flag focus',
  trace: 'Code path trace',
};

export function RadarBreadcrumb({
  level,
  flag,
  path,
  selected,
  onOverview,
  onFlag,
  onPathNode,
}: RadarBreadcrumbProps) {
  return (
    <div className="fr-breadcrumb" aria-label="Graph navigation">
      <div className="fr-breadcrumb-trail">
        <button
          type="button"
          onClick={onOverview}
          className={level === 'landscape' ? 'fr-crumb-active' : ''}
        >
          Landscape
        </button>
        {flag && (
          <>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={onFlag}
              className={level === 'focus' ? 'fr-crumb-active' : ''}
            >
              {flag.label}
            </button>
          </>
        )}
        {level === 'trace' &&
          path.map((node, index) => (
            <span className="fr-crumb-segment" key={`${node.id}-${index}`}>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => onPathNode(node)}
                className={selected?.id === node.id ? 'fr-crumb-active' : ''}
              >
                {node.label}
              </button>
            </span>
          ))}
      </div>
      <div className="fr-breadcrumb-side">
        <span className="fr-level">
          LEVEL {level === 'landscape' ? '1' : level === 'focus' ? '2' : '3'} · {LEVEL_LABEL[level]}
        </span>
        {level !== 'landscape' && (
          <button type="button" className="fr-link-button" onClick={onOverview}>
            ← Back to overview
          </button>
        )}
        {level === 'focus' && (
          <button type="button" className="fr-link-button" onClick={onFlag}>
            Clear focus
          </button>
        )}
      </div>
    </div>
  );
}
