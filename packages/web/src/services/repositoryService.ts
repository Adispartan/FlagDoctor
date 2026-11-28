import type { ScanReport } from '@flagdoctor/shared-types';
import { listScans, type StoredScan } from './scanService.js';

export interface RepositoryRegistration {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly environment: string;
  readonly createdAt: string;
}

export interface RepositoryView extends RepositoryRegistration {
  readonly origin: 'registration' | 'scan';
  readonly lastScanAt: string | null;
  readonly latestStatus: ScanReport['status'] | null;
  readonly findings: number;
  readonly languages: readonly string[];
  readonly scanId: string | null;
}

export const REPOSITORY_STORAGE_KEY = 'flagdoctor-repositories';

interface RepoStorage {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

function browserStorage(): RepoStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function isRegistration(value: unknown): value is RepositoryRegistration {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<RepositoryRegistration>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.path === 'string' &&
    typeof candidate.environment === 'string' &&
    typeof candidate.createdAt === 'string'
  );
}

function readRegistrations(store: RepoStorage | undefined): RepositoryRegistration[] {
  try {
    const raw = store?.getItem(REPOSITORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRegistration) : [];
  } catch {
    return [];
  }
}

function writeRegistrations(
  registrations: RepositoryRegistration[],
  store: RepoStorage | undefined,
): boolean {
  try {
    store?.setItem(REPOSITORY_STORAGE_KEY, JSON.stringify(registrations));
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
    // Fallback for non-secure contexts.
  }
  return `repo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function languageOf(path: string): string | null {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs'].includes(extension))
    return extension === 'ts' || extension === 'tsx' ? 'TypeScript' : 'JavaScript';
  if (extension === 'java') return 'Java';
  return null;
}

/** Derive repository views from real imported scans plus local registrations. */
export function deriveRepositoryViews(
  scans: readonly StoredScan[],
  registrations: readonly RepositoryRegistration[],
): RepositoryView[] {
  const views = new Map<string, RepositoryView>();

  for (const registration of registrations) {
    views.set(registration.path, {
      ...registration,
      origin: 'registration',
      lastScanAt: null,
      latestStatus: null,
      findings: 0,
      languages: [],
      scanId: null,
    });
  }

  for (const scan of scans) {
    const repository = scan.report.repository;
    if (!repository) continue;
    const languages = new Set<string>();
    for (const finding of scan.report.findings) {
      if (finding.filePath) {
        const language = languageOf(finding.filePath);
        if (language) languages.add(language);
      }
    }
    const existing = views.get(repository);
    if (existing) {
      views.set(repository, {
        ...existing,
        origin: 'scan',
        lastScanAt: existing.lastScanAt ?? scan.importedAt,
        latestStatus: existing.latestStatus ?? scan.report.status,
        findings: existing.findings + scan.report.summary.total,
        languages: Array.from(new Set([...existing.languages, ...languages])).sort(),
        scanId: existing.scanId ?? scan.id,
      });
    } else {
      views.set(repository, {
        id: `derived:${repository}`,
        name: repository,
        path: repository,
        environment: scan.report.environment,
        createdAt: scan.importedAt,
        origin: 'scan',
        lastScanAt: scan.importedAt,
        latestStatus: scan.report.status,
        findings: scan.report.summary.total,
        languages: Array.from(languages).sort(),
        scanId: scan.id,
      });
    }
  }

  return Array.from(views.values()).sort((a, b) =>
    (b.lastScanAt ?? b.createdAt).localeCompare(a.lastScanAt ?? a.createdAt),
  );
}

export function listRepositories(
  store: RepoStorage | undefined = browserStorage(),
): RepositoryView[] {
  return deriveRepositoryViews(listScans(), readRegistrations(store));
}

export type RepositoryResult =
  | { readonly ok: true; readonly registration: RepositoryRegistration }
  | { readonly ok: false; readonly error: string };

/** Store local registration metadata only — never read or validate filesystem paths here. */
export function addRepository(
  input: { name: string; path: string; environment: string },
  store: RepoStorage | undefined = browserStorage(),
): RepositoryResult {
  const name = input.name.trim();
  const repositoryPath = input.path.trim();
  const environment = input.environment.trim();
  if (!name) return { ok: false, error: 'Repository name is required.' };
  if (!repositoryPath) return { ok: false, error: 'Source directory is required.' };
  if (!environment) return { ok: false, error: 'Default environment is required.' };

  const registration: RepositoryRegistration = {
    id: newId(),
    name,
    path: repositoryPath,
    environment,
    createdAt: new Date().toISOString(),
  };
  if (!writeRegistrations([...readRegistrations(store), registration], store)) {
    return { ok: false, error: 'Browser storage is unavailable; registration was not saved.' };
  }
  return { ok: true, registration };
}

export function removeRepository(
  id: string,
  store: RepoStorage | undefined = browserStorage(),
): void {
  writeRegistrations(
    readRegistrations(store).filter((registration) => registration.id !== id),
    store,
  );
}
