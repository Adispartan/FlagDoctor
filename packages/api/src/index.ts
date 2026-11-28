import { Pool } from 'pg';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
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
  const config = parseApiConfig();
  const pool = new Pool({ connectionString: config.databaseUrl });
  const store = new PostgresStore(pool);
  const app = buildApp({ config, store });

  try {
    await app.listen({ port: config.port, host: config.host });
    process.stdout.write(`FlagDoctor API listening on ${config.host}:${config.port}\n`);
  } finally {
    await app.close();
    await pool.end();
  }
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (invokedDirectly) {
  startServer().catch((error: unknown) => {
    process.stderr.write(`FlagDoctor API failed to start: ${String(error)}\n`);
    process.exitCode = 1;
  });
}
