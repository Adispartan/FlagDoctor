import { readdir, rm, stat, statfs } from 'node:fs/promises';
import path from 'node:path';
import { CLONE_PREFIX, cloneBaseDir } from './remote-source.js';

export interface DiskUsage {
  readonly totalBytes: number;
  readonly usedBytes: number;
  /** Used fraction, 0 to 1. */
  readonly ratio: number;
}

export interface CleanupOptions {
  /** Directory that contains the clones. */
  readonly directory: string;
  /** Only entries whose name starts with this prefix are ever deleted. */
  readonly prefix?: string;
  /** Start cleaning when the disk is at least this full (default 0.9). */
  readonly threshold?: number;
  /** Stop once usage drops below this (default 0.8). */
  readonly target?: number;
  /** Never delete entries modified more recently than this, so running scans are safe (default 10 min). */
  readonly minAgeMs?: number;
  readonly now?: () => number;
  /** Injectable for tests; defaults to statfs on `directory`. */
  readonly measure?: (directory: string) => Promise<DiskUsage>;
  /** Report what would be deleted without deleting. */
  readonly dryRun?: boolean;
}

export interface CleanupResult {
  readonly before: DiskUsage;
  readonly after: DiskUsage;
  readonly triggered: boolean;
  readonly removed: readonly string[];
}

export async function measureDisk(directory: string): Promise<DiskUsage> {
  const info = await statfs(directory);
  const totalBytes = info.blocks * info.bsize;
  const usedBytes = (info.blocks - info.bfree) * info.bsize;
  return { totalBytes, usedBytes, ratio: totalBytes === 0 ? 0 : usedBytes / totalBytes };
}

/**
 * Delete the oldest clone directories while the disk is at least `threshold` full, until usage
 * falls below `target`. Entries are removed oldest-first by modification time.
 */
export async function cleanupOldRepos(options: CleanupOptions): Promise<CleanupResult> {
  const threshold = options.threshold ?? 0.9;
  const target = options.target ?? 0.8;
  const minAgeMs = options.minAgeMs ?? 10 * 60 * 1000;
  const now = options.now ?? Date.now;
  const measure = options.measure ?? measureDisk;
  const prefix = options.prefix ?? '';
  const directory = path.resolve(options.directory);

  const before = await measure(directory);
  if (before.ratio < threshold) {
    return { before, after: before, triggered: false, removed: [] };
  }

  let names: string[] = [];
  try {
    names = await readdir(directory);
  } catch {
    names = [];
  }
  const candidates: { path: string; mtime: number }[] = [];
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const full = path.join(directory, name);
    try {
      const info = await stat(full);
      if (!info.isDirectory()) continue;
      if (now() - info.mtimeMs < minAgeMs) continue;
      candidates.push({ path: full, mtime: info.mtimeMs });
    } catch {
      // Vanished between readdir and stat; ignore.
    }
  }
  candidates.sort((a, b) => a.mtime - b.mtime);

  const removed: string[] = [];
  let after = before;
  for (const candidate of candidates) {
    if (after.ratio < target) break;
    if (!options.dryRun) await rm(candidate.path, { recursive: true, force: true });
    removed.push(candidate.path);
    after = options.dryRun ? after : await measure(directory);
  }
  return { before, after, triggered: true, removed };
}

function numberFromEnv(value: string | undefined, fallback: number): number {
  const parsed = value === undefined || value.trim() === '' ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Cleanup configured from the environment (FLAGDOCTOR_CLEANUP_THRESHOLD, _TARGET, _MIN_AGE_MINUTES). */
export function cleanupOptionsFromEnv(env: NodeJS.ProcessEnv = process.env): CleanupOptions {
  return {
    directory: cloneBaseDir(env),
    prefix: CLONE_PREFIX,
    threshold: numberFromEnv(env.FLAGDOCTOR_CLEANUP_THRESHOLD, 0.9),
    target: numberFromEnv(env.FLAGDOCTOR_CLEANUP_TARGET, 0.8),
    minAgeMs: numberFromEnv(env.FLAGDOCTOR_CLEANUP_MIN_AGE_MINUTES, 10) * 60 * 1000,
  };
}

export function formatCleanup(result: CleanupResult): string {
  const pct = (usage: DiskUsage): string => `${(usage.ratio * 100).toFixed(1)}%`;
  if (!result.triggered) return `Disk ${pct(result.before)} used: below threshold, nothing to do.`;
  return `Disk ${pct(result.before)} used: removed ${result.removed.length} old clone(s), now ${pct(result.after)}.`;
}

/** Run cleanup every `intervalMs` in the background; returns a function that stops it. */
export function startCleanupSchedule(
  intervalMs: number,
  log: (message: string) => void = (message) => process.stdout.write(`${message}\n`),
  options: CleanupOptions = cleanupOptionsFromEnv(),
): () => void {
  const tick = (): void => {
    cleanupOldRepos(options)
      .then((result) => {
        if (result.triggered) log(formatCleanup(result));
      })
      .catch((error: unknown) => log(`Storage cleanup failed: ${String(error)}`));
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();
  return () => clearInterval(timer);
}
