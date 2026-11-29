// Usage: node scripts/reset-password.mjs <email> <new-password>
// Lists whether the account exists and sets a new PBKDF2 password hash. Reads DATABASE_URL from .env.
import { loadEnvFile } from '../packages/core/dist/index.js';
import { createDbPool } from '../packages/api/dist/db.js';
import { hashPassword } from '../packages/api/dist/crypto.js';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: node scripts/reset-password.mjs <email> <new-password (8+ chars)>');
  process.exit(1);
}
await loadEnvFile('.env', process.env);
const pool = createDbPool(process.env.DATABASE_URL);
try {
  const found = await pool.query('select id, left(password_hash, 8) as kind, disabled_at from users where lower(email) = lower($1)', [email]);
  if (found.rows.length === 0) {
    const all = await pool.query('select email from users order by created_at');
    console.error(`No user ${email}. Users in this database: ${all.rows.map((r) => r.email).join(', ') || '(none)'}`);
    process.exitCode = 1;
  } else {
    await pool.query('update users set password_hash = $1, disabled_at = null where id = $2', [await hashPassword(password), found.rows[0].id]);
    console.log(`Password updated for ${email} (previous hash type: ${found.rows[0].kind}).`);
  }
} finally {
  await pool.end();
}
