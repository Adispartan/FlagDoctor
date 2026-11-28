import type { DependencySite, FlagDependency } from '@flagdoctor/shared-types';
import type { StoredScan } from './scanService.js';

export interface DependencyFileGroup {
  readonly filePath: string;
  readonly classGroups: Map<string | null, DependencySite[]>;
}

/** Groups one flag's sites by file, then by enclosing class (null = module scope). */
export function groupSitesByFile(sites: readonly DependencySite[]): DependencyFileGroup[] {
  const byFile = new Map<string, DependencySite[]>();
  for (const site of sites) {
    const existing = byFile.get(site.filePath);
    if (existing) existing.push(site);
    else byFile.set(site.filePath, [site]);
  }

  return Array.from(byFile.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([filePath, fileSites]) => {
      const classGroups = new Map<string | null, DependencySite[]>();
      for (const site of fileSites) {
        const existing = classGroups.get(site.enclosingClass);
        if (existing) existing.push(site);
        else classGroups.set(site.enclosingClass, [site]);
      }
      return { filePath, classGroups };
    });
}

export function filterDependencies(
  dependencies: readonly FlagDependency[],
  filters: { query?: string; status?: FlagDependency['status'] | 'all' },
): FlagDependency[] {
  const query = filters.query?.trim().toLowerCase() ?? '';
  return dependencies.filter((dependency) => {
    if (filters.status && filters.status !== 'all' && dependency.status !== filters.status) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      dependency.flagName ?? '',
      ...dependency.files,
      ...dependency.classes,
      ...dependency.functions,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

/** True once at least one imported scan carries function/class-level dependency data. */
export function hasDependencyData(scans: readonly StoredScan[]): boolean {
  return scans.some((scan) => scan.report.dependencies.length > 0);
}
