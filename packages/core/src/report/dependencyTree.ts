import type { DependencySite, FlagDependency, ImpactNode } from '@flagdoctor/shared-types';

const STATUS_MARKER: Record<FlagDependency['status'], string> = {
  matched: '✔',
  missing: '✖',
  archived: '⚠',
  dynamic: '?',
  unknown: '·',
};

function groupBy<T, K>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const existing = map.get(key(item));
    if (existing) existing.push(item);
    else map.set(key(item), [item]);
  }
  return map;
}

function siteLabel(site: DependencySite): string {
  const scope = site.enclosingFunction ? `function ${site.enclosingFunction}()` : '(module scope)';
  return `${scope} — ${site.method} → ${site.expectedType} [${site.resolution}] L${site.line}`;
}

function impactLabel(node: ImpactNode): string {
  const scope = node.className ? `${node.className}.${node.functionName}()` : `${node.functionName}()`;
  return `${scope} [${node.layer}] — ${node.filePath}`;
}

function impactLines(site: DependencySite, indent: string): string[] {
  const lines: string[] = [];
  if (site.enclosingFunction !== null && site.callers.length === 0) {
    lines.push(`${indent}called by: none found — nothing in the scanned code calls ${site.enclosingFunction}()`);
  }
  if (site.callers.length > 0) {
    lines.push(`${indent}called by:`);
    for (const node of site.callers) lines.push(`${indent}  ${'  '.repeat(node.depth - 1)}↑ ${impactLabel(node)}`);
  }
  if (site.flow.length > 0) {
    lines.push(`${indent}in that flow, the caller also uses:`);
    for (const node of site.flow) lines.push(`${indent}  ${'  '.repeat(node.depth - 1)}→ ${impactLabel(node)}`);
  }
  if (site.callees.length > 0) {
    lines.push(`${indent}calls:`);
    for (const node of site.callees) lines.push(`${indent}  ${'  '.repeat(node.depth - 1)}↓ ${impactLabel(node)}`);
  }
  return lines;
}

/** Human-readable flag → file → class → function tree for the CLI. */
export function formatDependencyTree(dependencies: readonly FlagDependency[]): string {
  if (dependencies.length === 0) return 'No flag dependencies were found in the scanned sources.';

  const totalSites = dependencies.reduce((sum, dependency) => sum + dependency.sites.length, 0);
  const lines: string[] = [
    `Flag dependency map (${dependencies.length} flag${dependencies.length === 1 ? '' : 's'} · ${totalSites} usage site${totalSites === 1 ? '' : 's'})`,
    '',
  ];

  for (const dependency of dependencies) {
    const marker = STATUS_MARKER[dependency.status];
    const label = dependency.flagName ?? 'unresolved dynamic reference';
    lines.push(`${marker} ${label} (${dependency.status})`);

    const byFile = groupBy(dependency.sites, (site) => site.filePath);
    for (const [filePath, fileSites] of byFile) {
      lines.push(`  └─ ${filePath}`);
      const byClass = groupBy(fileSites, (site) => site.enclosingClass);
      for (const [className, classSites] of byClass) {
        if (className !== null) {
          lines.push(`      └─ class ${className}`);
          for (const site of classSites) {
            lines.push(`          └─ ${siteLabel(site)}`);
            lines.push(...impactLines(site, '              '));
          }
        } else {
          for (const site of classSites) {
            lines.push(`      └─ ${siteLabel(site)}`);
            lines.push(...impactLines(site, '          '));
          }
        }
      }
    }
    if (dependency.relatedCode.length > 0) {
      lines.push('  related code (inferred from the flag name, not from calls):');
      for (const related of dependency.relatedCode) {
        const name = related.className ?? related.filePath;
        lines.push(
          `    ~ ${name} [${related.layer}] — ${related.filePath} (matched: ${related.matchedTerms.join(', ')})`,
        );
        if (related.functions.length > 0) {
          lines.push(`        functions: ${related.functions.map((fn) => `${fn}()`).join(', ')}`);
        }
      }
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}
