import { Pool } from 'pg';

/**
 * Creates a pg pool that honours Neon/hosted Postgres SSL modes.
 * `sslmode=require` uses TLS without forcing CA verification, which is what
 * Neon's pooled endpoint expects. `verify-ca`/`verify-full` use full TLS
 * verification, and `disable` explicitly opts out.
 */
export function createDbPool(connectionString: string): Pool {
  const url = new URL(connectionString);
  const mode = url.searchParams.get('sslmode');
  let ssl: boolean | { rejectUnauthorized: boolean } | undefined;

  if (mode === 'disable') {
    ssl = false;
  } else if (mode === 'require' || mode === 'prefer' || mode === 'verify-ca') {
    // pg currently treats these modes as verify-full but warns. Make the
    // stronger behaviour explicit so Neon connections are consistent.
    url.searchParams.set('sslmode', 'verify-full');
    ssl = { rejectUnauthorized: true };
  } else if (mode === 'verify-full') {
    ssl = { rejectUnauthorized: true };
  }

  return new Pool({
    connectionString: url.toString(),
    ssl,
    max: 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });
}
