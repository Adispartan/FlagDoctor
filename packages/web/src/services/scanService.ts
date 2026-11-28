import { scanReportSchema, type ScanReport } from '@flagdoctor/shared-types';

export interface StoredScan {
  readonly id: string;
  /** Time the report was imported into this browser — not a fabricated scan time. */
  readonly importedAt: string;
  readonly report: ScanReport;
}

export const SCAN_STORAGE_KEY = 'flagdoctor-imported-scans';

interface ScanStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

function browserStorage(): ScanStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function isStoredScan(value: unknown): value is StoredScan {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<StoredScan>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.importedAt === 'string' &&
    scanReportSchema.safeParse(candidate.report).success
  );
}

function readAll(storage: ScanStorage | undefined): StoredScan[] {
  try {
    const raw = storage?.getItem(SCAN_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredScan) : [];
  } catch {
    return [];
  }
}

function writeAll(scans: StoredScan[], storage: ScanStorage | undefined): boolean {
  try {
    storage?.setItem(SCAN_STORAGE_KEY, JSON.stringify(scans));
    return true;
  } catch {
    return false;
  }
}

function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fall through to a non-cryptographic local identifier.
  }
  return `import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function listScans(store: ScanStorage | undefined = browserStorage()): StoredScan[] {
  return readAll(store).sort((a, b) => b.importedAt.localeCompare(a.importedAt));
}

export function getScan(
  id: string,
  store: ScanStorage | undefined = browserStorage(),
): StoredScan | null {
  return readAll(store).find((scan) => scan.id === id) ?? null;
}

export type ImportResult =
  { readonly ok: true; readonly scan: StoredScan } | { readonly ok: false; readonly error: string };

/** Import a real JSON report produced by the CLI. Nothing is simulated. */
export function importScanReport(
  text: string,
  store: ScanStorage | undefined = browserStorage(),
): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  const validation = scanReportSchema.safeParse(parsed);
  if (!validation.success) {
    return { ok: false, error: 'The JSON does not match the FlagDoctor scan report schema.' };
  }
  const scan: StoredScan = {
    id: newId(),
    importedAt: new Date().toISOString(),
    report: validation.data,
  };
  if (!writeAll([scan, ...readAll(store)], store)) {
    return { ok: false, error: 'Browser storage is unavailable; the report was not saved.' };
  }
  return { ok: true, scan };
}

export function deleteScan(id: string, store: ScanStorage | undefined = browserStorage()): void {
  writeAll(
    readAll(store).filter((scan) => scan.id !== id),
    store,
  );
}
