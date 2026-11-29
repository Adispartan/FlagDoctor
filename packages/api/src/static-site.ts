import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

/**
 * Serves the built dashboard (single-page app) from `directory`, falling back to index.html
 * for client-side routes. Returns null for API paths so the caller can route them elsewhere.
 */
export function createStaticHandler(
  directory: string,
): (request: Request) => Promise<Response | null> {
  const root = path.resolve(directory);
  return async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return null;
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    if (pathname.startsWith('/api/')) return null;
    const candidate = path.resolve(root, `.${pathname}`);
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      return new Response('Not found', { status: 404 });
    }
    let file = candidate;
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      await stat(file);
    } catch {
      file = path.join(root, 'index.html');
    }
    try {
      const body = await readFile(file);
      const extension = path.extname(file).toLowerCase();
      const immutable = file.includes(`${path.sep}assets${path.sep}`);
      return new Response(request.method === 'HEAD' ? null : body, {
        headers: {
          'Content-Type': TYPES[extension] ?? 'application/octet-stream',
          'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  };
}
