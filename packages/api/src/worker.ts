import { Pool } from '@neondatabase/serverless';
import { buildApp } from './app.js';
import { parseApiConfig } from './config.js';
import { PostgresStore } from './postgres-store.js';

/**
 * Cloudflare Worker entry. Serves `/api/*`; static web assets are served by the platform.
 * Configuration comes from Worker vars and secrets (see wrangler.jsonc), never from files.
 * Server-side scans of local/git codebases are not registered: Workers have no filesystem or
 * git, and the CLI covers scanning.
 */
interface WorkerEnv {
  readonly [name: string]: unknown;
}

interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

function stringEnv(env: WorkerEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

export default {
  async fetch(request: Request, env: WorkerEnv, context: WorkerContext): Promise<Response> {
    let config;
    try {
      config = parseApiConfig(stringEnv(env));
    } catch {
      return Response.json(
        { error: { code: 'misconfigured', message: 'The API is not configured' } },
        { status: 500 },
      );
    }
    // A pool per request: Workers cannot share sockets between requests.
    const pool = new Pool({ connectionString: config.databaseUrl });
    try {
      const app = buildApp({ config, store: new PostgresStore(pool) });
      return await app.fetch(request);
    } finally {
      context.waitUntil(pool.end());
    }
  },
};
