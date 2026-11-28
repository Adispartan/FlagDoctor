import type { Finding, ScanReport } from '@flagdoctor/shared-types';
import { listScans, type StoredScan } from './scanService.js';

export type ComparisonState = 'same' | 'added' | 'missing' | 'changed' | 'archived' | 'unavailable';

export interface ComparisonRow {
  readonly flagName: string;
  readonly first: 'present' | 'missing';
  readonly second: 'present' | 'missing';
  readonly firstRule: string | null;
  readonly secondRule: string | null;
  readonly firstSeverity: Finding['severity'] | null;
  readonly secondSeverity: Finding['severity'] | null;
  readonly state: ComparisonState;
}

export interface ComparisonResult {
  readonly rows: ComparisonRow[];
  readonly summary: Record<ComparisonState, number>;
  readonly note: string;
}

const NOTE =
  'Comparison is derived from findings in imported CLI reports. Exported reports do not include full Flagsmith feature snapshots, so value-level, type-level, multivariate and identity-level comparisons are unavailable.';

function findingsByEnvironment(
  scans: readonly StoredScan[],
  environment: string,
): Map<string, Finding> {
  const map = new Map<string, Finding>();
  for (const scan of scans) {
    if (scan.report.environment !== environment) continue;
    for (const finding of scan.report.findings) {
      if (finding.flagName) map.set(finding.flagName, finding);
    }
  }
  return map;
}

export function compareEnvironments(
  scans: readonly StoredScan[],
  firstEnvironment: string,
  secondEnvironment: string,
): ComparisonResult {
  const first = findingsByEnvironment(scans, firstEnvironment);
  const second = findingsByEnvironment(scans, secondEnvironment);
  const names = Array.from(new Set([...first.keys(), ...second.keys()])).sort();

  const rows: ComparisonRow[] = names.map((flagName) => {
    const a = first.get(flagName) ?? null;
    const b = second.get(flagName) ?? null;
    let state: ComparisonState = 'same';
    if (!a) state = 'added';
    else if (!b) state = 'missing';
    else if (a.ruleId === 'FD002' || b.ruleId === 'FD002') state = 'archived';
    else if (a.ruleId !== b.ruleId || a.severity !== b.severity) state = 'changed';
    return {
      flagName,
      first: a ? 'present' : 'missing',
      second: b ? 'present' : 'missing',
      firstRule: a?.ruleId ?? null,
      secondRule: b?.ruleId ?? null,
      firstSeverity: a?.severity ?? null,
      secondSeverity: b?.severity ?? null,
      state,
    };
  });

  const summary: Record<ComparisonState, number> = {
    same: 0,
    added: 0,
    missing: 0,
    changed: 0,
    archived: 0,
    unavailable: 0,
  };
  for (const row of rows) summary[row.state] += 1;

  return { rows, summary, note: NOTE };
}

export function availableEnvironments(scans: readonly StoredScan[] = listScans()): string[] {
  return Array.from(new Set(scans.map((scan) => scan.report.environment))).sort();
}

export function isComparable(report: ScanReport): boolean {
  return report.status === 'completed';
}
