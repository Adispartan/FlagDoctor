import { useMemo } from 'react';
import type { FlagDependency, ImpactNode } from '@flagdoctor/shared-types';
import { groupSitesByFile } from '../../services/dependencyService.js';

export const STATUS_LABEL: Record<FlagDependency['status'], string> = {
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

/** One flag with every file, class and function it touches, plus its call chains. */
export function DependencyCard({
  dependency,
  open = false,
}: {
  readonly dependency: FlagDependency;
  readonly open?: boolean;
}) {
  const fileGroups = useMemo(() => groupSitesByFile(dependency.sites), [dependency.sites]);
  return (
    <details className="dep-card" open={open}>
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
                      {site.enclosingFunction
                        ? `function ${site.enclosingFunction}()`
                        : 'module scope'}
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
            <p className="dep-impact-label">
              Related code (inferred from the flag name, not from calls)
            </p>
            <ul>
              {dependency.relatedCode.map((related) => (
                <li
                  key={`${related.filePath}#${related.className ?? ''}`}
                  className="dep-impact-node"
                >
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
