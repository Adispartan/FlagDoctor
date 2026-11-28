import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadEnvFile } from '@flagdoctor/core';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
import { createDbPool } from './db.js';
import { PostgresStore } from './postgres-store.js';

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
  const app = buildApp({ config, store });

  const shutdown = async (): Promise<void> => {
    await app.close();
    await pool.end();
  };

  try {
    await app.listen({ port: config.port, host: config.host });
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

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  startServer().catch((error: unknown) => {
    process.stderr.write(`FlagDoctor API failed to start: ${String(error)}\n`);
    process.exitCode = 1;
  });
}
