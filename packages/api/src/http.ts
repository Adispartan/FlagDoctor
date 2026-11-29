import { Hono } from 'hono';

/**
 * A small Fastify-shaped layer over Hono. The route modules were written against
 * `app.get(path, handler(request, reply))`; keeping that shape lets the same code run on
 * Node (`@hono/node-server`) and on Cloudflare Workers, and keeps `inject()` for tests.
 */

export interface HttpRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string | undefined>;
  readonly params: Record<string, string>;
  readonly query: Record<string, string | undefined>;
  readonly body: unknown;
}

export class HttpReply {
  statusCode = 200;
  readonly headers = new Headers();
  payload: unknown = undefined;
  redirectUrl: string | null = null;

  code(statusCode: number): this {
    this.statusCode = statusCode;
    return this;
  }

  header(name: string, value: string | readonly string[]): this {
    this.headers.delete(name);
    for (const item of typeof value === 'string' ? [value] : value) this.headers.append(name, item);
    return this;
  }

  send(payload: unknown): this {
    this.payload = payload;
    return this;
  }

  redirect(url: string, statusCode = 302): this {
    this.statusCode = statusCode;
    this.redirectUrl = url;
    return this;
  }
}

export type RouteHandler = (request: HttpRequest, reply: HttpReply) => unknown;
export type ErrorHandler = (error: unknown, request: HttpRequest, reply: HttpReply) => void;

export interface RouteOptions {
  /** Maximum request body in bytes (default 1 MiB, like Fastify). */
  readonly bodyLimit?: number;
}

export interface InjectOptions {
  readonly method?: string;
  readonly url: string;
  readonly payload?: unknown;
  readonly headers?: Record<string, string>;
}

export interface InjectResponse {
  readonly statusCode: number;
  readonly headers: Record<string, string | string[]>;
  readonly body: string;
  json(): Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export const DEFAULT_BODY_LIMIT = 1024 * 1024;

class PayloadTooLarge extends Error {
  readonly statusCode = 413;
}

class BadJson extends Error {
  readonly statusCode = 400;
}

export interface HttpApp {
  get(path: string, handler: RouteHandler): void;
  get(path: string, options: RouteOptions, handler: RouteHandler): void;
  post(path: string, handler: RouteHandler): void;
  post(path: string, options: RouteOptions, handler: RouteHandler): void;
  put(path: string, handler: RouteHandler): void;
  put(path: string, options: RouteOptions, handler: RouteHandler): void;
  patch(path: string, handler: RouteHandler): void;
  patch(path: string, options: RouteOptions, handler: RouteHandler): void;
  delete(path: string, handler: RouteHandler): void;
  delete(path: string, options: RouteOptions, handler: RouteHandler): void;
  setErrorHandler(handler: ErrorHandler): void;
  /** Web-standard entry point: `export default { fetch: app.fetch }` on Workers. */
  readonly fetch: (request: Request) => Promise<Response>;
  inject(options: InjectOptions): Promise<InjectResponse>;
}

export interface CreateHttpAppOptions {
  /** Origin allowed to make credentialed cross-origin requests. */
  readonly corsOrigin: string;
}

const CORS_METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';

export function createHttpApp(options: CreateHttpAppOptions): HttpApp {
  const hono = new Hono();
  let errorHandler: ErrorHandler = (_error, _request, reply) => {
    reply.code(500).send({ error: { code: 'internal_error', message: 'Request failed' } });
  };

  const corsHeaders = (request: Request): Headers => {
    const headers = new Headers();
    const origin = request.headers.get('origin');
    // Only the configured web origin may send credentialed requests.
    if (origin && origin === options.corsOrigin) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Credentials', 'true');
      headers.append('Vary', 'Origin');
    }
    return headers;
  };

  async function readBody(request: Request, limit: number): Promise<unknown> {
    if (request.method === 'GET' || request.method === 'HEAD') return undefined;
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (declared > limit) throw new PayloadTooLarge('Request body is too large');
    const text = await request.text();
    if (text.length === 0) return undefined;
    if (new TextEncoder().encode(text).length > limit) {
      throw new PayloadTooLarge('Request body is too large');
    }
    if (!(request.headers.get('content-type') ?? '').includes('json')) return text;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new BadJson('Request body is not valid JSON');
    }
  }

  function register(
    method: string,
    path: string,
    a: RouteOptions | RouteHandler,
    b?: RouteHandler,
  ): void {
    const handler = typeof a === 'function' ? a : b;
    const limit =
      typeof a === 'function' ? DEFAULT_BODY_LIMIT : (a.bodyLimit ?? DEFAULT_BODY_LIMIT);
    if (!handler) throw new Error(`Route ${method} ${path} has no handler`);
    hono.on(method, path, async (context) => {
      const raw = context.req.raw;
      const reply = new HttpReply();
      const headers: Record<string, string | undefined> = {};
      raw.headers.forEach((value, key) => {
        headers[key] = value;
      });
      const request: HttpRequest = {
        method: raw.method,
        url: raw.url,
        headers,
        params: context.req.param() as Record<string, string>,
        query: context.req.query(),
        body: undefined,
      };
      try {
        (request as { body: unknown }).body = await readBody(raw, limit);
        reply.payload = await handler(request, reply);
      } catch (error) {
        reply.payload = undefined;
        reply.redirectUrl = null;
        reply.statusCode = 200;
        errorHandler(error, request, reply);
      }
      const cors = corsHeaders(raw);
      cors.forEach((value, key) => reply.headers.append(key, value));
      if (reply.redirectUrl) {
        reply.headers.set('Location', reply.redirectUrl);
        return new Response(null, { status: reply.statusCode, headers: reply.headers });
      }
      if (reply.payload === undefined) {
        return new Response(null, {
          status: reply.statusCode === 200 ? 204 : reply.statusCode,
          headers: reply.headers,
        });
      }
      reply.headers.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify(reply.payload), {
        status: reply.statusCode,
        headers: reply.headers,
      });
    });
  }

  // CORS preflight for any route.
  hono.options('*', (context) => {
    const headers = corsHeaders(context.req.raw);
    if (headers.has('Access-Control-Allow-Origin')) {
      headers.set('Access-Control-Allow-Methods', CORS_METHODS);
      headers.set(
        'Access-Control-Allow-Headers',
        context.req.header('access-control-request-headers') ?? 'content-type, x-csrf-token',
      );
      headers.set('Access-Control-Max-Age', '600');
    }
    return new Response(null, { status: 204, headers });
  });

  hono.notFound(
    () =>
      new Response(JSON.stringify({ error: { code: 'not_found', message: 'Route not found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }),
  );

  const verb =
    (method: string) =>
    (path: string, a: RouteOptions | RouteHandler, b?: RouteHandler): void =>
      register(method, path, a, b);

  const fetchRequest = (request: Request): Promise<Response> =>
    Promise.resolve(hono.fetch(request));

  return {
    get: verb('GET'),
    post: verb('POST'),
    put: verb('PUT'),
    patch: verb('PATCH'),
    delete: verb('DELETE'),
    setErrorHandler(handler) {
      errorHandler = handler;
    },
    fetch: fetchRequest,
    async inject(input) {
      const headers = new Headers(input.headers ?? {});
      let body: string | undefined;
      if (input.payload !== undefined) {
        body = typeof input.payload === 'string' ? input.payload : JSON.stringify(input.payload);
        if (!headers.has('content-type')) headers.set('content-type', 'application/json');
      }
      const url = input.url.startsWith('http') ? input.url : `http://localhost${input.url}`;
      const response = await fetchRequest(
        new Request(url, { method: input.method ?? 'GET', headers, body }),
      );
      const text = await response.text();
      const out: Record<string, string | string[]> = {};
      response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') out[key] = value;
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) out['set-cookie'] = cookies;
      return {
        statusCode: response.status,
        headers: out,
        body: text,
        json: () => (text ? (JSON.parse(text) as Record<string, any>) : {}), // eslint-disable-line @typescript-eslint/no-explicit-any
      };
    },
  };
}
