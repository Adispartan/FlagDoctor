import { z } from 'zod';
import { DEFAULT_FLAGSMITH_BASE_URL } from '@flagdoctor/shared-types';
import { FlagsmithAdapterError, errorMessage, redact } from './errors.js';

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  baseUrl: string;
  token: string;
  timeoutMs: number;
  maxRetries: number;
  retryDelayMs: number;
  fetchImpl?: FetchLike;
}

const MAX_PAGES = 50;

/** Join a configured base URL with /api/v1 exactly once. */
export function normalizeBaseUrl(input: string | undefined = DEFAULT_FLAGSMITH_BASE_URL): string {
  const raw = input.trim();
  if (raw === '') {
    throw new FlagsmithAdapterError('configuration', 'Flagsmith base URL must not be empty');
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FlagsmithAdapterError('configuration', 'Flagsmith base URL must be an absolute URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new FlagsmithAdapterError('configuration', 'Flagsmith base URL must use http or https');
  }
  if (url.username !== '' || url.password !== '') {
    throw new FlagsmithAdapterError(
      'configuration',
      'Flagsmith base URL must not contain credentials',
    );
  }

  let path = url.pathname.replace(/\/+$/, '');
  const versionedIndex = path.lastIndexOf('/api/v1');
  if (versionedIndex >= 0) {
    path = path.slice(0, versionedIndex + '/api/v1'.length);
  } else if (path === '/api' || path.endsWith('/api')) {
    path = `${path}/v1`;
  } else {
    path = `${path}/api/v1`;
  }

  url.pathname = path;
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/, '');
}

/** Read the secret Organisation API token from the environment. */
export function readTokenFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  const token = env.FLAGSMITH_TOKEN?.trim() ?? '';
  if (token === '') {
    throw new FlagsmithAdapterError(
      'configuration',
      'FLAGSMITH_TOKEN is required for Flagsmith Management API access',
    );
  }
  return token;
}

function statusError(
  status: number,
  url: string,
  body: string,
  token: string,
): FlagsmithAdapterError {
  const path = (() => {
    try {
      return new URL(url).pathname;
    } catch {
      return 'request';
    }
  })();
  const detail = redact(body.slice(0, 200), [token]);
  const message = `Flagsmith API returned HTTP ${status} for ${path}${detail ? `: ${detail}` : ''}`;

  if (status === 401) return new FlagsmithAdapterError('authentication', message, status);
  if (status === 403) return new FlagsmithAdapterError('authorization', message, status);
  if (status === 404) return new FlagsmithAdapterError('not_found', message, status);
  if (status === 429) return new FlagsmithAdapterError('rate_limited', message, status);
  if (status >= 500) return new FlagsmithAdapterError('server', message, status);
  return new FlagsmithAdapterError('invalid_response', message, status);
}

function shouldRetry(error: FlagsmithAdapterError): boolean {
  return (
    error.kind === 'rate_limited' ||
    error.kind === 'timeout' ||
    error.kind === 'network' ||
    error.kind === 'server'
  );
}

async function delay(milliseconds: number): Promise<void> {
  if (milliseconds <= 0) return;
  await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

interface Paginated<T> {
  count: number;
  next: string | null;
  results: T[];
}

/** Small read-only HTTP client with redacted errors and bounded retries. */
export class FlagsmithHttpClient {
  readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: HttpClientOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.token = options.token;
    this.timeoutMs = options.timeoutMs;
    this.maxRetries = options.maxRetries;
    this.retryDelayMs = options.retryDelayMs;
    // Bound wrapper: Workers throw "Illegal invocation" if fetch is called as a method of another object.
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  }

  buildUrl(path: string, params: Record<string, string | number> = {}): string {
    const url = new URL(`${this.baseUrl}/${path.replace(/^\/+/, '')}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    return url.toString();
  }

  async getJson<T>(url: string, parse: (value: unknown) => T): Promise<T> {
    const target =
      url.startsWith('http://') || url.startsWith('https://') ? url : this.buildUrl(url);
    let lastError: FlagsmithAdapterError | null = null;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const response = await this.fetchJson(target);
        return parse(response);
      } catch (error) {
        const typed =
          error instanceof FlagsmithAdapterError
            ? error
            : new FlagsmithAdapterError(
                'invalid_response',
                redact(errorMessage(error), [this.token]),
              );
        lastError = typed;
        if (!shouldRetry(typed) || attempt === this.maxRetries) throw typed;
        await delay(this.retryDelayMs * 2 ** attempt);
      }
    }
    throw lastError ?? new FlagsmithAdapterError('network', 'Flagsmith request failed');
  }

  async getAllPages<T>(
    path: string,
    params: Record<string, string | number>,
    parseItem: (value: unknown) => T,
  ): Promise<T[]> {
    let nextUrl: string | null = this.buildUrl(path, params);
    const results: T[] = [];
    let pages = 0;

    while (nextUrl !== null && pages < MAX_PAGES) {
      if (!this.isAllowedUrl(nextUrl)) {
        throw new FlagsmithAdapterError(
          'invalid_response',
          'Flagsmith pagination URL is outside the configured API base',
        );
      }
      const currentUrl: string = nextUrl;
      const page: Paginated<T> = await this.getJson<Paginated<T>>(currentUrl, (raw) =>
        parsePaginated(raw, parseItem),
      );
      results.push(...page.results);
      pages += 1;
      nextUrl = page.next;
    }

    if (nextUrl !== null) {
      throw new FlagsmithAdapterError(
        'invalid_response',
        'Flagsmith pagination exceeded the page limit',
      );
    }
    return results;
  }

  private isAllowedUrl(url: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }
    const base = new URL(this.baseUrl);
    return (
      parsed.origin === base.origin &&
      parsed.username === '' &&
      parsed.password === '' &&
      (parsed.pathname === base.pathname || parsed.pathname.startsWith(`${base.pathname}/`))
    );
  }

  private async fetchJson(url: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Api-Key ${this.token}`,
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new FlagsmithAdapterError('timeout', 'Flagsmith request timed out');
      }
      throw new FlagsmithAdapterError(
        'network',
        redact(`Flagsmith request failed: ${errorMessage(error)}`, [this.token]),
      );
    }

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw statusError(response.status, url, body, this.token);
    }

    try {
      return await response.json();
    } catch {
      throw new FlagsmithAdapterError('invalid_response', 'Flagsmith response was not valid JSON');
    }
  }
}

function parsePaginated<T>(raw: unknown, parseItem: (value: unknown) => T): Paginated<T> {
  const envelope = z
    .object({
      count: z.number().int(),
      next: z.string().nullable().optional(),
      results: z.array(z.unknown()),
    })
    .parse(raw);
  return {
    count: envelope.count,
    next: envelope.next ?? null,
    results: envelope.results.map(parseItem),
  };
}
