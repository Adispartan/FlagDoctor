import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { FlagDependency, ImpactNode } from '@flagdoctor/shared-types';
import { CodeBlock, CopyButton, EmptyState, LoadingSkeleton, PageHeader } from '../components/app/ui.js';
import { filterDependencies, groupSitesByFile } from '../services/dependencyService.js';
import { listScans, type StoredScan } from '../services/scanService.js';

const STATUS_LABEL: Record<FlagDependency['status'], string> = {
  matched: 'Matched',
  missing: 'Missing',
  archived: 'Archived',
  dynamic: 'Dynamic',
  unknown: 'Unknown',
};

function ImpactList({
  title,
  direction,
  nodes,
}: {
  readonly title: string;
  readonly direction: 'up' | 'down';
  readonly nodes: readonly ImpactNode[];
}) {
  if (nodes.length === 0) return null;
  return (
    <div className="dep-impact">
      <p className="dep-impact-label">{title}</p>
      <ul>
        {nodes.map((node, index) => (
          <li key={index} className="dep-impact-node">
            <span aria-hidden="true">{direction === 'up' ? '↑' : '↓'}</span>{' '}
            <span className={`dep-layer dep-layer-${node.layer}`}>{node.layer}</span>{' '}
            {node.className ? `${node.className}.${node.functionName}()` : `${node.functionName}()`}
            <span className="panel-meta"> — {node.filePath}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DependencyCard({ dependency }: { readonly dependency: FlagDependency }) {
  const fileGroups = useMemo(() => groupSitesByFile(dependency.sites), [dependency.sites]);
  return (
    <details className="dep-card">
      <summary>
        <span className={`dep-status dep-status-${dependency.status}`}>
          {STATUS_LABEL[dependency.status]}
        </span>
        <strong>{dependency.flagName ?? 'Unresolved dynamic reference'}</strong>
        <span className="panel-meta">
          {dependency.files.length} file{dependency.files.length === 1 ? '' : 's'} ·{' '}
          {dependency.classes.length} class{dependency.classes.length === 1 ? '' : 'es'} ·{' '}
          {dependency.functions.length} function{dependency.functions.length === 1 ? '' : 's'} ·{' '}
          {dependency.sites.length} site{dependency.sites.length === 1 ? '' : 's'}
        </span>
      </summary>
      <div className="dep-tree">
        {fileGroups.map((group) => (
          <div className="dep-file" key={group.filePath}>
            <p className="dep-file-label">{group.filePath}</p>
            {Array.from(group.classGroups.entries()).map(([className, sites]) => (
              <div className="dep-class" key={className ?? '(module scope)'}>
                {className !== null && <p className="dep-class-label">class {className}</p>}
                <ul>
                  {sites.map((site, index) => (
                    <li key={index} className="dep-site">
                      {site.enclosingFunction ? `function ${site.enclosingFunction}()` : 'module scope'}
                      {' — '}
                      {site.method} → {site.expectedType} [{site.resolution}] · line {site.line}
                      {site.enclosingFunction !== null && site.callers.length === 0 && (
                        <p className="dep-impact-label">
                          Called by: none found in the scanned code
                        </p>
                      )}
                      <ImpactList title="Called by" direction="up" nodes={site.callers} />
                      <ImpactList
                        title="In that flow, the caller also uses"
                        direction="down"
                        nodes={site.flow}
                      />
                      <ImpactList title="Calls" direction="down" nodes={site.callees} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
        {dependency.relatedCode.length > 0 && (
          <div className="dep-impact">
            <p className="dep-impact-label">Related code (inferred from the flag name, not from calls)</p>
            <ul>
              {dependency.relatedCode.map((related) => (
                <li key={`${related.filePath}#${related.className ?? ''}`} className="dep-impact-node">
                  <span aria-hidden="true">~</span>{' '}
                  <span className={`dep-layer dep-layer-${related.layer}`}>{related.layer}</span>{' '}
                  {related.className ?? related.filePath}
                  {related.functions.length > 0 &&
                    ` — ${related.functions.map((fn) => `${fn}()`).join(', ')}`}
                  <span className="panel-meta">
                    {' '}
                    — {related.filePath} · matched: {related.matchedTerms.join(', ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

export function FlagDependencyPage() {
  const [scans, setScans] = useState<StoredScan[] | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'all' | FlagDependency['status']>('all');
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    const loaded = listScans();
    setScans(loaded);
    setScanId((current) => current ?? loaded[0]?.id ?? null);
  }, []);

  const scan = scans?.find((candidate) => candidate.id === scanId) ?? null;
  const dependencies = useMemo(
    () => (scan ? filterDependencies(scan.report.dependencies, { query, status }) : []),
    [scan, query, status],
  );

  const header = (
    <PageHeader
      eyebrow="INTELLIGENCE / DEPENDENCIES"
      title="Flag Dependencies"
      description="Which files, classes and functions every flag affects, from the CLI's static analysis."
      actions={
        <Link className="button button-ghost" to="/scans">
          Scan history
        </Link>
      }
    />
  );

  if (scans === null) {
    return (
      <>
        {header}
        <LoadingSkeleton rows={5} />
      </>
    );
  }

  if (scans.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No imported scans"
          description="Run `flagdoctor scan` and import its JSON report to see which flags affect which code."
          actions={
            <Link className="button button-primary" to="/scans/new">
              Configure a scan
            </Link>
          }
        />
      </>
    );
  }

  if (!scan || scan.report.dependencies.length === 0) {
    return (
      <>
        {header}
        <section className="app-panel radar-controls">
          <label>
            Scan
            <select value={scanId ?? ''} onChange={(event) => setScanId(event.target.value)}>
              {scans.map((candidate) => (
                <option value={candidate.id} key={candidate.id}>
                  {candidate.report.environment} · {new Date(candidate.importedAt).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
        </section>
        <EmptyState
          title="No dependency data in this report"
          description="This report was produced by an older FlagDoctor CLI. Re-run `flagdoctor scan` with the current CLI and import the new report to see function and class-level dependencies."
        />
      </>
    );
  }

  return (
    <>
      {header}
      <section className="app-panel radar-controls">
        <div className="filter-bar">
          <label>
            Scan
            <select value={scanId ?? ''} onChange={(event) => setScanId(event.target.value)}>
              {scans.map((candidate) => (
                <option value={candidate.id} key={candidate.id}>
                  {candidate.report.environment} · {new Date(candidate.importedAt).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Search
            <input
              type="search"
              value={query}
              placeholder="Flag, file, class, function"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as 'all' | FlagDependency['status'])
              }
            >
              <option value="all">All statuses</option>
              {(['matched', 'missing', 'archived', 'dynamic', 'unknown'] as const).map((value) => (
                <option value={value} key={value}>
                  {STATUS_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="filter-count">
          {dependencies.length} of {scan.report.dependencies.length} flags
        </p>
      </section>

      {dependencies.length === 0 ? (
        <EmptyState
          title="No matching flags"
          description="Try a different search or clear the status filter."
        />
      ) : (
        <section className="app-panel">
          <div className="dep-list">
            {dependencies.map((dependency) => (
              <DependencyCard dependency={dependency} key={dependency.flagKey} />
            ))}
          </div>
        </section>
      )}

      <section className="app-panel">
        <div className="panel-head">
          <h2>AI-assisted review</h2>
          <span className="panel-meta">Run from the CLI, then re-import the report</span>
        </div>
        <p>
          <code>flagdoctor analyze --env {scan.report.environment}</code> sends this same dependency
          map plus the deterministic findings to an LLM (Groq) and merges back any misconfigurations
          it finds as <code>FDLLM</code> findings — visible on the{' '}
          <Link to={`/scans/${scan.id}`}>scan results page</Link> once you re-import its JSON output.
          No code or API keys ever leave your machine through this browser.
        </p>
        <button type="button" className="button button-ghost" onClick={() => setShowRaw((v) => !v)}>
          {showRaw ? 'Hide' : 'Show'} compiled dependency JSON
        </button>
        {showRaw && (
          <>
            <CodeBlock
              label="dependencies[]"
              code={JSON.stringify(scan.report.dependencies, null, 2)}
            />
            <CopyButton value={JSON.stringify(scan.report.dependencies, null, 2)} label="COPY JSON" />
          </>
        )}
      </section>
    </>
  );
}
