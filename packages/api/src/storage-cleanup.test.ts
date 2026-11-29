import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupOldRepos, type DiskUsage } from './storage-cleanup.js';

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fixture(): Promise<string> {
  const base = await mkdtemp(path.join(os.tmpdir(), 'fd-cleanup-test-'));
  dirs.push(base);
  const ages: Record<string, number> = {
    'flagdoctor-scan-old': 5000,
    'flagdoctor-scan-mid': 3000,
    'flagdoctor-scan-new': 1000,
    'flagdoctor-scan-fresh': 0,
    'unrelated-dir': 9000,
  };
  const now = Date.now();
  for (const [name, ageSeconds] of Object.entries(ages)) {
    const dir = path.join(base, name);
    await mkdir(dir);
    await writeFile(path.join(dir, 'f.txt'), 'x');
    const time = new Date(now - ageSeconds * 1000);
    await utimes(dir, time, time);
  }
  return base;
}

/** Fake disk: starts at `start` with 4 clones; each deleted clone frees 5 percentage points. */
function fakeDisk(start: number, directory: string) {
  return async (): Promise<DiskUsage> => {
    const left = (await readdir(directory)).filter((n) => n.startsWith('flagdoctor-scan-')).length;
    const ratio = start - (4 - left) * 0.05;
    return { totalBytes: 100, usedBytes: ratio * 100, ratio };
  };
}

describe('cleanupOldRepos', () => {
  it('does nothing below the threshold', async () => {
    const base = await fixture();
    const result = await cleanupOldRepos({
      directory: base,
      prefix: 'flagdoctor-scan-',
      measure: async () => ({ totalBytes: 100, usedBytes: 89, ratio: 0.89 }),
    });
    expect(result.triggered).toBe(false);
    expect(await readdir(base)).toHaveLength(5);
  });

  it('removes the oldest matching clones first until below the target, sparing fresh and unrelated ones', async () => {
    const base = await fixture();
    const result = await cleanupOldRepos({
      directory: base,
      prefix: 'flagdoctor-scan-',
      measure: fakeDisk(0.92, base),
      minAgeMs: 60_000,
    });
    expect(result.triggered).toBe(true);
    expect(result.removed.map((p) => path.basename(p))).toEqual([
      'flagdoctor-scan-old',
      'flagdoctor-scan-mid',
      'flagdoctor-scan-new',
    ]);
    const left = await readdir(base);
    expect(left).toContain('flagdoctor-scan-fresh');
    expect(left).toContain('unrelated-dir');
  });

  it('dry run deletes nothing', async () => {
    const base = await fixture();
    const result = await cleanupOldRepos({
      directory: base,
      prefix: 'flagdoctor-scan-',
      measure: async () => ({ totalBytes: 100, usedBytes: 95, ratio: 0.95 }),
      minAgeMs: 60_000,
      dryRun: true,
    });
    expect(result.removed).toHaveLength(3);
    expect(await readdir(base)).toHaveLength(5);
  });
});
