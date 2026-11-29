import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cleanupOldRepos, cleanupOptionsFromEnv, formatCleanup } from './storage-cleanup.js';

/**
 * One-off cleanup: `node packages/api/dist/cleanup.js [--dry-run]`.
 * Deletes the oldest temporary clones when the disk is 90% full or more.
 */
async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const result = await cleanupOldRepos({ ...cleanupOptionsFromEnv(), dryRun });
  process.stdout.write(`${formatCleanup(result)}${dryRun ? ' (dry run)' : ''}\n`);
  for (const removed of result.removed) process.stdout.write(`  ${removed}\n`);
}

function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

if (isEntryPoint()) {
  main().catch((error: unknown) => {
    process.stderr.write(`Storage cleanup failed: ${String(error)}\n`);
    process.exitCode = 1;
  });
}
