import { scanReportSchema, type ScanReport } from '@flagdoctor/shared-types';
import { resolveActiveProject, type ActiveProject } from './activeProject.js';
import { api, type ScanSummaryDto } from './apiClient.js';
import type { StoredScan } from './scanService.js';

/** Reports never change once stored, so a fetched one can be reused for the whole session. */
const reportCache = new Map<string, StoredScan>();

function toStored(summary: ScanSummaryDto, report: unknown): StoredScan | null {
  const parsed = scanReportSchema.safeParse(report);
  if (!parsed.success) return null;
  return { id: summary.id, importedAt: summary.createdAt, report: parsed.data };
}

async function project(): Promise<ActiveProject | null> {
  return resolveActiveProject();
}

/** Newest-first scans of the active project, loaded from the FlagDoctor API. */
export async function loadScans(limit = 50): Promise<StoredScan[]> {
  const active = await project();
  if (!active) return [];
  const { scans } = await api.listScans(active.workspaceId, active.projectId);
  const loaded = await Promise.all(
    scans.slice(0, limit).map(async (summary): Promise<StoredScan | null> => {
      const cached = reportCache.get(summary.id);
      if (cached) return cached;
      const full = await api.getScan(active.workspaceId, active.projectId, summary.id);
      const stored = toStored(summary, full.report);
      if (stored) reportCache.set(summary.id, stored);
      return stored;
    }),
  );
  return loaded.filter((scan): scan is StoredScan => scan !== null);
}

export async function loadScan(scanId: string): Promise<StoredScan | null> {
  const cached = reportCache.get(scanId);
  if (cached) return cached;
  const active = await project();
  if (!active) return null;
  try {
    const full = await api.getScan(active.workspaceId, active.projectId, scanId);
    const stored = toStored(full.scan, full.report);
    if (stored) reportCache.set(scanId, stored);
    return stored;
  } catch (error) {
    if (
      error instanceof Error &&
      'status' in error &&
      (error as { status: number }).status === 404
    ) {
      return null;
    }
    throw error;
  }
}

export type ImportOutcome =
  { readonly ok: true; readonly scanId: string } | { readonly ok: false; readonly error: string };

/** Validates a CLI `--format json` report in the browser, then stores it on the server. */
export async function importReportToServer(text: string): Promise<ImportOutcome> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  const report = scanReportSchema.safeParse(parsed);
  if (!report.success) {
    return { ok: false, error: 'The JSON does not match the FlagDoctor scan report schema.' };
  }
  const active = await project();
  if (!active) return { ok: false, error: 'Create a project first (Settings → onboarding).' };
  const { scan } = await api.importScan(
    active.workspaceId,
    active.projectId,
    report.data satisfies ScanReport,
  );
  return { ok: true, scanId: scan.id };
}

export async function removeScan(scanId: string): Promise<void> {
  const active = await project();
  if (!active) return;
  await api.deleteScan(active.workspaceId, active.projectId, scanId);
  reportCache.delete(scanId);
}

/** Runs a scan on the server against a saved local codebase and returns the stored scan id. */
export async function runServerScan(environment: string, codebaseId?: string): Promise<string> {
  const active = await project();
  if (!active) throw new Error('Create a project first.');
  const { scan } = await api.runScan(active.workspaceId, active.projectId, {
    environment,
    codebaseId,
  });
  return scan.id;
}

export function clearScanCache(): void {
  reportCache.clear();
}

/** Asks the server to run AI analysis on a stored scan; returns the id of the new analyzed scan. */
export async function analyzeScanOnServer(scanId: string): Promise<string> {
  const active = await project();
  if (!active) throw new Error('Create a project first.');
  const { scan } = await api.analyzeScan(active.workspaceId, active.projectId, scanId);
  return scan.id;
}
