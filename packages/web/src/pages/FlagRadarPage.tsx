import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { FlagDependency } from '@flagdoctor/shared-types';
import { AiAnalysisPanel } from '../components/app/AiAnalysisPanel.js';
import { DependencyCard } from '../components/app/DependencyCards.js';
import { CodeBlock, CopyButton } from '../components/app/ui.js';
import {
  GalaxyCanvas,
  GalaxyLegend,
  NodeInspector,
  RadarBreadcrumb,
  RadarControls,
  RadarHeader,
  RadarOverview,
} from '../components/flagradar/index.js';
import {
  buildGalaxy,
  galaxyStats,
  graphNeighbours,
  layoutGalaxy,
  projectGalaxy,
  relationGroup,
  searchDependencies,
  searchResultNodes,
  sharedFileIds,
  type ExplorationLevel,
  type GalaxyLayoutMode,
  type GalaxyNode,
  type RelationToggles,
} from '../components/flagradar/galaxy.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { useScans } from '../hooks/useScans.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import '../components/flagradar/flagradar.css';

const DEFAULT_RELATIONS: RelationToggles = {
  direct: true,
  calls: false,
  shared: true,
  inferred: false,
};

export function FlagRadarPage() {
  const { scans, error, reload } = useScans();
  const reducedMotion = useReducedMotion();

  const [scanId, setScanId] = useState<string | null>(null);
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<FlagDependency['status'] | 'all'>('all');
  const [level, setLevel] = useState<ExplorationLevel>('landscape');
  const [focus, setFocus] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkId, setCheckId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [relations, setRelations] = useState<RelationToggles>(DEFAULT_RELATIONS);
  const [layoutMode, setLayoutMode] = useState<GalaxyLayoutMode>('network');
  const [hovered, setHovered] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    if (!scans) return;
    setScanId((current) => {
      if (current) return current;
      return scans.find((scan) => scan.report.dependencies.length > 0)?.id ?? scans[0]?.id ?? null;
    });
  }, [scans]);

  const scan = scans?.find((candidate) => candidate.id === scanId) ?? null;
  const dependencies = useMemo(
    () => (scan ? searchDependencies(scan.report.dependencies, query, status) : []),
    [scan, query, status],
  );
  const stats = useMemo(() => galaxyStats(dependencies), [dependencies]);
  const fullLayout = useMemo(
    () => layoutGalaxy(buildGalaxy(dependencies), layoutMode),
    [dependencies, layoutMode],
  );
  const projection = useMemo(
    () =>
      projectGalaxy(fullLayout, {
        level,
        flagKey: focus || null,
        checkId,
        expanded,
        relations,
      }),
    [fullLayout, level, focus, checkId, expanded, relations],
  );
  const visibleLayout = projection.layout;
  const byId = useMemo(
    () => new Map(fullLayout.nodes.map((node) => [node.id, node])),
    [fullLayout],
  );
  const flagNode = focus ? (byId.get(`flag:${focus}`) ?? null) : null;
  const selectedNode = selectedId ? (byId.get(selectedId) ?? null) : null;
  const searchResults = useMemo(() => searchResultNodes(fullLayout, query), [fullLayout, query]);
  const relationCounts = useMemo(() => {
    const counts: Record<keyof RelationToggles, number> = {
      direct: 0,
      calls: 0,
      shared: 0,
      inferred: 0,
    };
    for (const edge of fullLayout.edges) counts[relationGroup(edge)] += 1;
    return counts;
  }, [fullLayout]);
  const sharedIds = useMemo(() => sharedFileIds(fullLayout), [fullLayout]);

  const expandableIds = useMemo(() => {
    const ids = new Set<string>();
    if (level === 'landscape') return ids;
    for (const node of visibleLayout.nodes) {
      const total = fullLayout.edges.filter(
        (edge) => edge.source === node.id || edge.target === node.id,
      ).length;
      const shown = visibleLayout.edges.filter(
        (edge) => edge.source === node.id || edge.target === node.id,
      ).length;
      if (total > shown) ids.add(node.id);
    }
    return ids;
  }, [visibleLayout, fullLayout, level]);

  const childCount = selectedNode
    ? fullLayout.edges.filter(
        (edge) =>
          (edge.source === selectedNode.id || edge.target === selectedNode.id) &&
          !visibleLayout.edges.some((visible) => visible.id === edge.id),
      ).length
    : 0;
  const highlighted =
    level === 'trace' && projection.path.length > 0
      ? new Set(projection.path.map((node) => node.id))
      : hovered
        ? graphNeighbours(visibleLayout, hovered, 1)
        : selectedId
          ? graphNeighbours(visibleLayout, selectedId, 2)
          : flagNode
            ? graphNeighbours(visibleLayout, flagNode.id, 2)
            : null;

  const overview = (): void => {
    setLevel('landscape');
    setFocus('');
    setSelectedId(null);
    setCheckId(null);
    setExpanded(new Set());
    setCameraTarget(null);
  };

  const chooseFocus = (value: string): void => {
    if (!value) {
      overview();
      return;
    }
    setLevel('focus');
    setFocus(value);
    setSelectedId(`flag:${value}`);
    setCheckId(null);
    setExpanded(new Set());
    setCameraTarget(`flag:${value}`);
  };

  const selectNode = (node: GalaxyNode): void => {
    setSelectedId(node.id);
    setCameraTarget(node.id);
    if (node.kind === 'flag' && node.flagKey) {
      chooseFocus(node.flagKey);
      return;
    }
    if (node.kind === 'check') {
      setLevel('trace');
      setCheckId(node.id);
      if (node.flagKey) setFocus(node.flagKey);
      return;
    }
    if (level === 'landscape') {
      setLevel('focus');
      if (node.flagKey) setFocus(node.flagKey);
    }
  };

  const pickSearchResult = (node: GalaxyNode): void => selectNode(node);

  const toggleExpand = (id: string): void => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearFilters = (): void => {
    setQuery('');
    setStatus('all');
    overview();
  };

  const chooseScan = (id: string): void => {
    setScanId(id);
    overview();
  };

  const className = `fr-page${reducedMotion ? ' fr-no-motion' : ''}`;
  const header = (
    <RadarHeader
      project={scan?.report.project?.name ?? null}
      environment={scan?.report.environment ?? null}
      scanCount={scans?.length ?? 0}
    />
  );

  const controls = scan ? (
    <RadarControls
      scans={scans ?? []}
      scanId={scanId}
      dependencies={scan.report.dependencies}
      query={query}
      status={status}
      focus={focus}
      layout={layoutMode}
      view={view}
      relations={relations}
      relationCounts={relationCounts}
      searchResults={searchResults}
      matchCount={dependencies.length}
      nodeCount={visibleLayout.nodes.length}
      edgeCount={visibleLayout.edges.length}
      hiddenCount={projection.hiddenCount}
      onScan={chooseScan}
      onQuery={setQuery}
      onStatus={setStatus}
      onFocus={chooseFocus}
      onLayout={setLayoutMode}
      onView={setView}
      onToggleRelation={(key) => setRelations((current) => ({ ...current, [key]: !current[key] }))}
      onPickResult={pickSearchResult}
      onClearFilters={clearFilters}
    />
  ) : null;

  if (error) {
    return (
      <div className={className}>
        {header}
        <section className="fr-notice" role="alert">
          Scan history could not be loaded: {error}
          <button type="button" className="fr-link-button" onClick={reload}>
            Retry
          </button>
        </section>
      </div>
    );
  }

  if (scans === null) {
    return (
      <div className={className}>
        {header}
        <div className="fr-list-panel" aria-label="Loading graph">
          <HamsterLoader size={7} className="fd-hamster-loader--centered" />
          <div className="fr-empty">Loading dependency data…</div>
        </div>
      </div>
    );
  }

  if (scans.length === 0) {
    return (
      <div className={className}>
        {header}
        <section className="fr-list-panel fr-empty">
          <h2>No network to explore yet</h2>
          <p>Run a scan with the current CLI (or from this app) to build a dependency map.</p>
          <Link className="button button-primary" to="/scans/new">
            Start a Scan →
          </Link>
        </section>
      </div>
    );
  }

  if (!scan || scan.report.dependencies.length === 0) {
    return (
      <div className={className}>
        {header}
        {controls}
        <section className="fr-list-panel fr-empty">
          <h2>No dependency data in this scan</h2>
          <p>
            Re-run <code>flagdoctor graph</code> with the current version to populate FlagRadar.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className={className}>
      {header}
      {controls}
      <RadarOverview stats={stats} />
      <RadarBreadcrumb
        level={level}
        flag={flagNode}
        path={projection.path}
        selected={selectedNode}
        onOverview={overview}
        onFlag={() => focus && chooseFocus(focus)}
        onPathNode={(node) => {
          setSelectedId(node.id);
          setCameraTarget(node.id);
        }}
      />

      {dependencies.length === 0 ? (
        <section className="fr-list-panel fr-empty">
          <h2>No flags match these filters</h2>
          <button type="button" className="button button-ghost" onClick={clearFilters}>
            Clear filters
          </button>
        </section>
      ) : view === 'list' ? (
        <section className="fr-list-panel">
          <div className="fr-raw-head">
            <h2>Dependency cards</h2>
            <span className="fr-context-label">{dependencies.length} flags</span>
          </div>
          <div className="fr-list-body dep-list">
            {dependencies.map((dependency) => (
              <DependencyCard
                key={dependency.flagKey}
                dependency={dependency}
                open={dependency.flagKey === focus}
              />
            ))}
          </div>
        </section>
      ) : (
        <div className="fr-workspace">
          <section className="fr-graph-panel">
            <GalaxyCanvas
              layout={visibleLayout}
              highlighted={highlighted}
              selectedId={selectedId}
              hoveredId={hovered}
              cameraTarget={cameraTarget}
              reducedMotion={reducedMotion}
              expandableIds={expandableIds}
              expandedIds={expanded}
              sharedIds={sharedIds}
              onToggleExpand={toggleExpand}
              onHover={setHovered}
              onSelect={selectNode}
            />
            <GalaxyLegend />
          </section>
          <NodeInspector
            node={selectedNode}
            layout={fullLayout}
            findings={scan.report.findings}
            path={projection.path}
            shared={Boolean(selectedNode && sharedIds.has(selectedNode.id))}
            expanded={Boolean(selectedNode && expanded.has(selectedNode.id))}
            childCount={childCount}
            onExpand={() => selectedNode && toggleExpand(selectedNode.id)}
            onClear={() => {
              setSelectedId(null);
              setCameraTarget(null);
              if (level === 'trace') setLevel('focus');
            }}
            onFocusFlag={chooseFocus}
          />
        </div>
      )}

      <AiAnalysisPanel scan={scan} />

      <section className="fr-raw-panel">
        <div className="fr-raw-head">
          <h2>Compiled dependency data</h2>
          <span className="fr-context-label">Nothing is discarded by graph filters</span>
        </div>
        <div className="fr-raw-body">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => setShowRaw((v) => !v)}
          >
            {showRaw ? 'Hide' : 'Show'} compiled dependency JSON
          </button>
          {showRaw && (
            <>
              <CodeBlock
                code={JSON.stringify(scan.report.dependencies, null, 2)}
                label="dependencies[]"
              />
              <CopyButton
                value={JSON.stringify(scan.report.dependencies, null, 2)}
                label="COPY JSON"
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
