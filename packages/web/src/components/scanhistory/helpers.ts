import type { StoredScan } from '../../services/scanService.js';

export type StatusFilter = 'all' | 'completed' | 'partial' | 'failed';
export type SortMode = 'recent' | 'oldest' | 'findings' | 'status';

export interface HistoryFilters {
  readonly query: string;
  readonly status: StatusFilter;
  readonly environment: string;
}

export function share(value: number, total: number): number {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

export interface HistoryMetrics {
  readonly total: number;
  readonly completed: number;
  readonly withFindings: number;
  readonly needsReview: number;
}

export function historyMetrics(scans: readonly StoredScan[]): HistoryMetrics {
  return {
    total: scans.length,
    completed: scans.filter((scan) => scan.report.status === 'completed').length,
    withFindings: scans.filter((scan) => scan.report.summary.total > 0).length,
    needsReview: scans.filter(
      (scan) => scan.report.status === 'partial' || scan.report.status === 'failed',
    ).length,
  };
}

/** Preserves the exact haystack used by the previous Scan History page. */
export function searchHaystack(scan: StoredScan): string {
  return [
    scan.report.project?.name ?? '',
    scan.report.environment,
    scan.report.repository ?? '',
    ...scan.report.findings.map(
      (finding) => `${finding.ruleId} ${finding.flagName ?? ''} ${finding.filePath ?? ''}`,
    ),
  ]
    .join(' ')
    .toLowerCase();
}

export function filterScans(scans: readonly StoredScan[], filters: HistoryFilters): StoredScan[] {
  const needle = filters.query.trim().toLowerCase();
  return scans.filter((scan) => {
    if (filters.status !== 'all' && scan.report.status !== filters.status) return false;
    if (filters.environment !== 'all' && scan.report.environment !== filters.environment)
      return false;
    if (!needle) return true;
    return searchHaystack(scan).includes(needle);
  });
}

const STATUS_RANK: Record<StoredScan['report']['status'], number> = {
  completed: 0,
  partial: 1,
  failed: 2,
};

/** Deterministic sorting; the original order is "newest first". */
export function sortScans(scans: readonly StoredScan[], sort: SortMode): StoredScan[] {
  const rows = [...scans];
  const byNewest = (a: StoredScan, b: StoredScan): number =>
    b.importedAt.localeCompare(a.importedAt) || b.id.localeCompare(a.id);
  const byOldest = (a: StoredScan, b: StoredScan): number =>
    a.importedAt.localeCompare(b.importedAt) || a.id.localeCompare(b.id);

  switch (sort) {
    case 'oldest':
      return rows.sort(byOldest);
    case 'findings':
      return rows.sort((a, b) => b.report.summary.total - a.report.summary.total || byNewest(a, b));
    case 'status':
      return rows.sort(
        (a, b) => STATUS_RANK[a.report.status] - STATUS_RANK[b.report.status] || byNewest(a, b),
      );
    default:
      return rows.sort(byNewest);
  }
}

export function availableEnvironments(scans: readonly StoredScan[]): string[] {
  return Array.from(new Set(scans.map((scan) => scan.report.environment))).sort();
}

export function formatExact(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Relative label for recent dates; older dates use a compact absolute form. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (day === startOfToday) return `Today · ${time}`;
  if (day === startOfToday - 86_400_000) return `Yesterday · ${time}`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
