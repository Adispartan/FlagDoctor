import type { Finding } from '@flagdoctor/shared-types';
import type { StoredScan } from '../../services/scanService.js';
import type { ComparisonRow, ComparisonState } from '../../services/comparisonService.js';

export interface EnrichedRow extends ComparisonRow {
  readonly firstFinding: Finding | null;
  readonly secondFinding: Finding | null;
  readonly filePaths: readonly string[];
  readonly messages: readonly string[];
}

export interface EnvironmentScanInfo {
  readonly environment: string;
  readonly total: number;
  readonly latest: StoredScan | null;
  readonly completed: number;
  readonly partial: number;
  readonly failed: number;
  readonly comparable: boolean;
}

export interface RowFilters {
  readonly query: string;
  readonly state: ComparisonState | 'all';
  readonly rule: string;
  readonly severity: string;
  readonly filePath: string;
}

export interface ComparisonHealth {
  readonly errorDifferences: number;
  readonly oneSided: number;
  readonly archivedOrUnresolved: number;
  readonly incompleteScans: number;
}

export const STATE_LABEL: Record<ComparisonState, string> = {
  same: 'Same finding state',
  added: 'Present only in first',
  missing: 'Present only in second',
  changed: 'Rule / severity changed',
  archived: 'Archived flag',
  unavailable: 'Unavailable evidence',
};

export const STATE_EXPLANATION: Record<ComparisonState, string> = {
  same: 'Both selected environments have a finding for this flag with the same rule and severity. This is not proof that the live configuration is identical.',
  added:
    'A finding exists only in the first selected environment. No matching finding was found in the second.',
  missing:
    'A finding exists only in the second selected environment. No matching finding was found in the first.',
  changed: 'Both environments have a finding, but the rule or severity differs between them.',
  archived:
    'At least one finding identifies an archived flag (FD002). This classification takes precedence over rule or severity changes.',
  unavailable: 'No usable finding-level evidence was available for this flag.',
};

/** Mirrors the last-write-wins lookup used by compareEnvironments(). */
export function findEvidence(
  scans: readonly StoredScan[],
  environment: string,
  flagName: string,
): Finding | null {
  let finding: Finding | null = null;
  for (const scan of scans) {
    if (scan.report.environment !== environment) continue;
    for (const candidate of scan.report.findings) {
      if (candidate.flagName === flagName) finding = candidate;
    }
  }
  return finding;
}

export function latestScanFor(
  scans: readonly StoredScan[],
  environment: string,
): StoredScan | null {
  return scans.find((scan) => scan.report.environment === environment) ?? null;
}

export function environmentInfo(
  scans: readonly StoredScan[],
  environment: string,
): EnvironmentScanInfo {
  const matching = scans.filter((scan) => scan.report.environment === environment);
  const completed = matching.filter((scan) => scan.report.status === 'completed').length;
  return {
    environment,
    total: matching.length,
    latest: matching[0] ?? null,
    completed,
    partial: matching.filter((scan) => scan.report.status === 'partial').length,
    failed: matching.filter((scan) => scan.report.status === 'failed').length,
    comparable: completed > 0,
  };
}

export function enrichRows(
  rows: readonly ComparisonRow[],
  scans: readonly StoredScan[],
  firstEnvironment: string,
  secondEnvironment: string,
): EnrichedRow[] {
  return rows.map((row) => {
    const firstFinding = findEvidence(scans, firstEnvironment, row.flagName);
    const secondFinding = findEvidence(scans, secondEnvironment, row.flagName);
    return {
      ...row,
      firstFinding,
      secondFinding,
      filePaths: Array.from(
        new Set(
          [firstFinding?.filePath, secondFinding?.filePath].filter((value): value is string =>
            Boolean(value),
          ),
        ),
      ).sort(),
      messages: [firstFinding?.message, secondFinding?.message].filter((value): value is string =>
        Boolean(value),
      ),
    };
  });
}

export function filterRows(rows: readonly EnrichedRow[], filters: RowFilters): EnrichedRow[] {
  const needle = filters.query.trim().toLowerCase();
  const pathNeedle = filters.filePath.trim().toLowerCase();
  return rows.filter((row) => {
    if (filters.state !== 'all' && row.state !== filters.state) return false;
    if (
      filters.rule !== 'all' &&
      row.firstRule !== filters.rule &&
      row.secondRule !== filters.rule
    ) {
      return false;
    }
    if (
      filters.severity !== 'all' &&
      row.firstSeverity !== filters.severity &&
      row.secondSeverity !== filters.severity
    ) {
      return false;
    }
    if (pathNeedle && !row.filePaths.some((path) => path.toLowerCase().includes(pathNeedle))) {
      return false;
    }
    if (!needle) return true;
    return [
      row.flagName,
      ...row.filePaths,
      row.firstRule ?? '',
      row.secondRule ?? '',
      ...row.messages,
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });
}

export function comparisonHealth(
  rows: readonly EnrichedRow[],
  infos: readonly EnvironmentScanInfo[],
): ComparisonHealth {
  const errors = (finding: Finding | null): boolean => finding?.severity === 'error';
  return {
    errorDifferences: rows.filter(
      (row) => row.state !== 'same' && (errors(row.firstFinding) || errors(row.secondFinding)),
    ).length,
    oneSided: rows.filter((row) => row.state === 'added' || row.state === 'missing').length,
    archivedOrUnresolved: rows.filter(
      (row) =>
        row.state === 'archived' ||
        row.firstFinding?.ruleId === 'FD006' ||
        row.secondFinding?.ruleId === 'FD006',
    ).length,
    incompleteScans: infos.reduce((sum, info) => sum + info.partial + info.failed, 0),
  };
}

export function stateTone(state: ComparisonState): string {
  switch (state) {
    case 'added':
      return 'info';
    case 'missing':
      return 'danger';
    case 'changed':
      return 'accent';
    case 'archived':
      return 'warning';
    default:
      return 'neutral';
  }
}

export function formatScanTime(iso: string | null): string {
  if (!iso) return 'No timestamp';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
