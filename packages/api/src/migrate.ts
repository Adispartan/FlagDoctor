import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadEnvFile } from '@flagdoctor/core';
import { parseDatabaseConfig } from './config.js';
import { createDbPool } from './db.js';

/** Applies numbered SQL migrations. Run from the repository root via `npm run api:migrate`. */
export async function runMigrations(): Promise<void> {
  const config = parseDatabaseConfig();
  // Neon recommends the unpooled endpoint for DDL/migrations.
  const connectionString = config.databaseUrlUnpooled || config.databaseUrl;
  const directory = path.resolve('packages/api/migrations');
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
  const pool = createDbPool(connectionString);
  const client = await pool.connect();

  try {
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    for (const file of files) {
      const applied = await client.query(`SELECT 1 FROM schema_migrations WHERE name = $1`, [file]);
      if (applied.rowCount) continue;
      const sql = await readFile(path.join(directory, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [file]);
        await client.query('COMMIT');
        process.stdout.write(`Applied ${file}\n`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
}

function redact(error: unknown, secrets: readonly string[]): string {
  let message = error instanceof Error ? error.message : String(error);
  for (const secret of secrets) {
    if (secret !== '') message = message.split(secret).join('[REDACTED]');
  }
  return message;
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
  let secrets: string[] = [];
  try {
    await loadEnvFile(path.resolve('.env'), process.env);
    const config = parseDatabaseConfig();
    secrets = [config.databaseUrl, config.databaseUrlUnpooled];
    await runMigrations();
  } catch (error) {
    process.stderr.write(`Migration failed: ${redact(error, secrets)}\n`);
    process.exitCode = 1;
  }
}
