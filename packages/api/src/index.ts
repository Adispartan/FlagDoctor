import path from 'node:path';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadEnvFile } from '@flagdoctor/core';
import { serve, type ServerType } from '@hono/node-server';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
import { createDbPool } from './db.js';
import { PostgresStore } from './postgres-store.js';
import { createServerScanRegistrar } from './server-scans.js';
import { createStaticHandler } from './static-site.js';
import { startCleanupSchedule } from './storage-cleanup.js';

/** Phase label retained from the foundation scaffold. */
export const API_PHASE = 'foundation' as const;

export function describeApi(): string {
  return `@flagdoctor/api (${API_PHASE})`;
}

export { buildApp } from './app.js';
export { parseApiConfig } from './config.js';
export { MemoryStore } from './memory-store.js';
export { PostgresStore } from './postgres-store.js';
export type { ApiConfig } from './config.js';
export type { Store } from './store-types.js';

export async function startServer(): Promise<void> {
  await loadEnvFile(path.resolve('.env'), process.env);
  const config = parseApiConfig();
  const pool = createDbPool(config.databaseUrl);
  const store = new PostgresStore(pool);
  const app = buildApp({
    config,
    store,
    registerServerScans: createServerScanRegistrar(),
  });

  // Optionally serve the built dashboard from the same origin (used on Render).
  const staticDir = process.env.FLAGDOCTOR_STATIC_DIR?.trim();
  const serveStatic = staticDir ? createStaticHandler(staticDir) : null;
  const fetchHandler = async (request: Request): Promise<Response> =>
    (serveStatic ? await serveStatic(request) : null) ?? app.fetch(request);

  // Periodically delete old temporary clones when the disk is nearly full (0 disables).
  const cleanupMinutes = Number(process.env.FLAGDOCTOR_CLEANUP_INTERVAL_MINUTES ?? 10);
  const stopCleanup =
    cleanupMinutes > 0 ? startCleanupSchedule(cleanupMinutes * 60 * 1000) : () => undefined;

  let server: ServerType | undefined;
  const shutdown = async (): Promise<void> => {
    stopCleanup();
    await new Promise<void>((resolve) => {
      if (!server) return resolve();
      server.close(() => resolve());
    });
    await pool.end();
  };

  try {
    await new Promise<void>((resolve, reject) => {
      server = serve({ fetch: fetchHandler, port: config.port, hostname: config.host }, () =>
        resolve(),
      );
      server.once('error', reject);
    });
  } catch (error) {
    await shutdown();
    throw error;
  }
  process.stdout.write(`FlagDoctor API listening on ${config.host}:${config.port}\n`);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void shutdown().finally(() => process.exit(0));
    });
  }
}

/** True when this file is the process entry point, also when launched through a symlink (nvm, npm bin shims). */
function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

const invokedDirectly = isEntryPoint();
if (invokedDirectly) {
  startServer().catch((error: unknown) => {
    process.stderr.write(`FlagDoctor API failed to start: ${String(error)}\n`);
    process.exitCode = 1;
  });
}
