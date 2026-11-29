import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedActionButton } from '../components/ui/AnimatedActionButton.js';
import { HamsterLoader } from '../components/ui/HamsterLoader.js';
import type { ComparisonState } from '../services/comparisonService.js';
import { availableEnvironments, compareEnvironments } from '../services/comparisonService.js';
import {
  CompareFilters,
  CompareHeader,
  CompareHealth,
  ComparisonDrawer,
  ComparisonSummary,
  DifferenceBoard,
  EnvironmentSelector,
} from '../components/environmentcompare/index.js';
import {
  comparisonHealth,
  enrichRows,
  environmentInfo,
  filterRows,
  latestScanFor,
  type EnrichedRow,
} from '../components/environmentcompare/helpers.js';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { resolveActiveProject } from '../services/activeProject.js';
import { api, type SummaryDto } from '../services/apiClient.js';
import { useScans } from '../hooks/useScans.js';
import '../components/environmentcompare/environmentcompare.css';

export function EnvironmentComparisonPage() {
  const { scans, error, reload } = useScans();
  const reducedMotion = useReducedMotion();
  const [projectName, setProjectName] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryDto | null>(null);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [compared, setCompared] = useState<{ first: string; second: string } | null>(null);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<ComparisonState | 'all'>('all');
  const [rule, setRule] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [filePath, setFilePath] = useState('');
  const [selected, setSelected] = useState<EnrichedRow | null>(null);

  useEffect(() => {
    let active = true;
    resolveActiveProject()
      .then(async (project) => {
        if (!active) return;
        setProjectName(project?.projectName ?? null);
        if (!project) return;
        const loaded = await api.summary(project.workspaceId, project.projectId);
        if (active) setSummary(loaded);
      })
      .catch(() => {
        if (active) {
          setProjectName(null);
          setSummary(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const environments = useMemo(() => (scans ? availableEnvironments(scans) : null), [scans]);

  useEffect(() => {
    if (!environments) return;
    setFirst(environments[0] ?? '');
    setSecond(environments[1] ?? environments[0] ?? '');
  }, [environments]);

  const result = useMemo(
    () => (compared && scans ? compareEnvironments(scans, compared.first, compared.second) : null),
    [compared, scans],
  );

  const rows = useMemo<EnrichedRow[]>(
    () =>
      compared && result && scans
        ? enrichRows(result.rows, scans, compared.first, compared.second)
        : [],
    [compared, result, scans],
  );

  const rules = useMemo(
    () =>
      Array.from(
        new Set(
          rows
            .flatMap((row) => [row.firstRule, row.secondRule])
            .filter((value): value is string => Boolean(value)),
        ),
      ).sort(),
    [rows],
  );

  const filtered = useMemo(
    () => filterRows(rows, { query, state, rule, severity, filePath }),
    [rows, query, state, rule, severity, filePath],
  );

  const infos = useMemo(
    () =>
      compared
        ? [
            environmentInfo(scans ?? [], compared.first),
            environmentInfo(scans ?? [], compared.second),
          ]
        : [],
    [compared, scans],
  );
  const health = useMemo(() => comparisonHealth(rows, infos), [rows, infos]);
  const firstTarget =
    summary?.flagsmith?.environments.find((item) => item.alias === compared?.first)
      ?.flagsmithEnvironment ?? null;
  const secondTarget =
    summary?.flagsmith?.environments.find((item) => item.alias === compared?.second)
      ?.flagsmithEnvironment ?? null;

  const clearFilters = (): void => {
    setQuery('');
    setState('all');
    setRule('all');
    setSeverity('all');
    setFilePath('');
  };

  const runComparison = (): void => {
    if (!first || !second || first === second) return;
    setCompared({ first, second });
    setSelected(null);
    clearFilters();
  };

  const swap = (): void => {
    setFirst(second);
    setSecond(first);
    if (compared) {
      setCompared({ first: second, second: first });
      setSelected(null);
    }
  };

  const className = `ec-page${reducedMotion ? ' ec-no-motion' : ''}`;
  const header = (
    <CompareHeader project={projectName} environmentCount={environments?.length ?? 0} />
  );

  if (error) {
    return (
      <div className={className}>
        {header}
        <section className="ec-notice" role="alert">
          Scan history could not be loaded: {error}
          <button type="button" onClick={reload}>
            Retry
          </button>
        </section>
      </div>
    );
  }

  if (environments === null) {
    return (
      <div className={className}>
        {header}
        <div className="ec-section" role="status" aria-label="Loading comparison">
          <HamsterLoader size={7} className="fd-hamster-loader--centered" />
          {[0, 1, 2, 3].map((item) => (
            <div className="ec-skeleton-line" key={item} />
          ))}
        </div>
      </div>
    );
  }

  if (environments.length < 2) {
    return (
      <div className={className}>
        {header}
        <section className="ec-section ec-empty">
          <h2>At least two environments are needed</h2>
          <p>
            Comparison needs usable scan reports from two environments. Scan the same project with{' '}
            <code>--env development</code> and <code>--env production</code> (or another explicit
            alias), then return here.
          </p>
          <div className="ec-empty-actions">
            <AnimatedActionButton
              label="New Scan"
              icon={<span aria-hidden="true">→</span>}
              to="/scans/new"
            />
            <Link className="button button-ghost" to="/settings">
              Review environment mappings
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={className}>
      {header}
      <EnvironmentSelector
        environments={environments}
        first={first}
        second={second}
        firstInfo={compared ? (infos[0] ?? null) : environmentInfo(scans ?? [], first)}
        secondInfo={compared ? (infos[1] ?? null) : environmentInfo(scans ?? [], second)}
        firstTarget={firstTarget}
        secondTarget={secondTarget}
        onFirst={setFirst}
        onSecond={setSecond}
        onSwap={swap}
        onCompare={runComparison}
      />

      {!compared || !result ? (
        <section className="ec-section ec-empty">
          <h2>Select two environments to compare</h2>
          <p>
            The comparison uses finding-level evidence from stored reports. It is read-only and
            never changes Flagsmith configuration.
          </p>
        </section>
      ) : (
        <>
          <ComparisonSummary
            result={result}
            first={compared.first}
            second={compared.second}
            firstInfo={infos[0] ?? null}
            secondInfo={infos[1] ?? null}
          />
          <CompareHealth health={health} infos={infos} note={result.note} />

          {rows.length === 0 ? (
            <section className="ec-section ec-empty">
              <h2>No differences found by the current rules</h2>
              <p>
                Neither environment has finding-level differences for this comparison. This is not
                proof that the live Flagsmith environments are identical.
              </p>
            </section>
          ) : (
            <section className="ec-section">
              <CompareFilters
                query={query}
                state={state}
                rule={rule}
                severity={severity}
                filePath={filePath}
                rules={rules}
                matchCount={filtered.length}
                totalCount={rows.length}
                onQuery={setQuery}
                onState={setState}
                onRule={setRule}
                onSeverity={setSeverity}
                onFilePath={setFilePath}
                onClear={clearFilters}
              />
              {filtered.length === 0 ? (
                <section className="ec-empty">
                  <h2>No results match these filters</h2>
                  <p>Adjust the search or filters, or clear them to see all comparison results.</p>
                  <button type="button" className="button button-ghost" onClick={clearFilters}>
                    Clear all filters
                  </button>
                </section>
              ) : (
                <DifferenceBoard
                  rows={filtered}
                  first={compared.first}
                  second={compared.second}
                  onSelect={setSelected}
                />
              )}
            </section>
          )}
        </>
      )}

      {selected && compared && (
        <ComparisonDrawer
          row={selected}
          first={compared.first}
          second={compared.second}
          note={result?.note ?? ''}
          firstScanId={latestScanFor(scans ?? [], compared.first)?.id ?? null}
          secondScanId={latestScanFor(scans ?? [], compared.second)?.id ?? null}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
