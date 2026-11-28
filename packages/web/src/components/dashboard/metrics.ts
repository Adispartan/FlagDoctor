import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';

type RuleId = Finding['ruleId'];

export interface RuleMeta {
  readonly id: RuleId;
  readonly label: string;
  readonly description: string;
  readonly tone: 'error' | 'warning' | 'info';
}

/** Only rules that exist in the current shared schema. Never invent an FD003 row. */
export const DASHBOARD_RULES: readonly RuleMeta[] = [
  {
    id: 'FD001',
    label: 'Missing flag',
    description: 'A code reference has no matching feature in the snapshot.',
    tone: 'error',
  },
  {
    id: 'FD002',
    label: 'Archived reference',
    description: 'An archived feature is still referenced in source.',
    tone: 'error',
  },
  {
    id: 'FD004',
    label: 'Type mismatch',
    description: 'The expected type conflicts with the configured value.',
    tone: 'warning',
  },
  {
    id: 'FD006',
    label: 'Dynamic reference',
    description: 'The flag name could not be resolved statically.',
    tone: 'info',
  },
  {
    id: 'FDLLM',
    label: 'AI-assisted hint',
    description: 'Low-confidence hint from an optional AI review.',
    tone: 'info',
  },
];

export interface RuleStat extends RuleMeta {
  readonly count: number;
  /** Most recent scan containing this rule, for a real navigation target. */
  readonly scanId: string | null;
}

export function ruleStats(scans: readonly StoredScan[]): RuleStat[] {
  return DASHBOARD_RULES.map((rule) => {
    let count = 0;
    let scanId: string | null = null;
    for (const scan of scans) {
      const hits = scan.report.findings.filter((finding) => finding.ruleId === rule.id);
      if (hits.length > 0) {
        count += hits.length;
        scanId ??= scan.id;
      }
    }
    return { ...rule, count, scanId };
  });
}

export type StatusCounts = Record<ScanReport['status'], number>;

export function statusCounts(scans: readonly StoredScan[]): StatusCounts {
  const counts: StatusCounts = { completed: 0, partial: 0, failed: 0 };
  for (const scan of scans) counts[scan.report.status] += 1;
  return counts;
}

export interface SeverityCounts {
  readonly error: number;
  readonly warning: number;
  readonly info: number;
  readonly total: number;
}

export function severityCounts(report: ScanReport): SeverityCounts {
  const { errors, warnings, info, total } = report.summary;
  return { error: errors, warning: warnings, info, total };
}

export interface FileCounts {
  readonly scanned: number;
  readonly skipped: number;
  readonly total: number;
  readonly scannedPercent: number;
}

export function fileCounts(report: ScanReport): FileCounts {
  const scanned = report.summary.scannedFiles;
  const skipped = report.summary.skippedFiles;
  const total = scanned + skipped;
  return {
    scanned,
    skipped,
    total,
    scannedPercent: total === 0 ? 0 : Math.round((scanned / total) * 100),
  };
}

export function share(value: number, total: number): number {
  return total === 0 ? 0 : Math.round((value / total) * 100);
}

/** Splits an ISO timestamp into a compact date and time for dense scan rows. */
export function formatScanTime(iso: string): { date: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: iso, time: '' };
  return {
    date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    time: date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
  };
}
