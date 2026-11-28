import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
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

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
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
