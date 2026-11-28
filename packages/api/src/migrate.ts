import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { parseApiConfig } from './config.js';

/** Applies numbered SQL migrations. Run from the repository root via `npm run api:migrate`. */
export async function runMigrations(): Promise<void> {
  const config = parseApiConfig();
  const directory = path.resolve('packages/api/migrations');
  const files = (await readdir(directory)).filter((file) => file.endsWith('.sql')).sort();
  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        name text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    for (const file of files) {
      const applied = await pool.query(`SELECT 1 FROM schema_migrations WHERE name = $1`, [file]);
      if (applied.rowCount) continue;
      const sql = await readFile(path.join(directory, file), 'utf8');
      await pool.query('BEGIN');
      try {
        await pool.query(sql);
        await pool.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [file]);
        await pool.query('COMMIT');
        process.stdout.write(`Applied ${file}\n`);
      } catch (error) {
        await pool.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await pool.end();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));
if (invokedDirectly) {
  runMigrations().catch((error: unknown) => {
    process.stderr.write(`Migration failed: ${String(error)}\n`);
    process.exitCode = 1;
  });
}
