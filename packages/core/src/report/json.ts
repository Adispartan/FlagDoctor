import type { ScanReport } from '@flagdoctor/shared-types';

/** Stable JSON representation of the same Finding[] used by the terminal report. */
export function formatJsonReport(report: ScanReport): string {
  return JSON.stringify(report, null, 2);
}
