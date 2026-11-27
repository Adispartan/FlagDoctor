import { describe, expect, it, vi } from 'vitest';
import {
  FlagsmithAdapterError,
  FlagsmithHttpClient,
  normalizeBaseUrl,
  readTokenFromEnv,
  type FetchLike,
} from '@flagdoctor/core';

const TOKEN = 'unit-test-token';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function clientWith(
  fetchImpl: FetchLike,
  overrides: Partial<ConstructorParameters<typeof FlagsmithHttpClient>[0]> = {},
) {
  return new FlagsmithHttpClient({
    baseUrl: 'https://api.flagsmith.com/api/v1',
    token: TOKEN,
    timeoutMs: 1000,
    maxRetries: 0,
    retryDelayMs: 0,
    fetchImpl,
    ...overrides,
  });
}

describe('normalizeBaseUrl', () => {
  it('uses the hosted Management API prefix by default', () => {
    expect(normalizeBaseUrl()).toBe('https://api.flagsmith.com/api/v1');
  });

  it('does not duplicate /api/v1', () => {
    expect(normalizeBaseUrl('https://self.example/api/v1')).toBe('https://self.example/api/v1');
    expect(normalizeBaseUrl('https://self.example/api/v1/')).toBe('https://self.example/api/v1');
    expect(normalizeBaseUrl('https://self.example/api/v1/docs/')).toBe(
      'https://self.example/api/v1',
    );
  });

  it('adds the prefix to self-hosted roots and /api', () => {
    expect(normalizeBaseUrl('https://self.example/')).toBe('https://self.example/api/v1');
    expect(normalizeBaseUrl('https://self.example/base/api')).toBe(
      'https://self.example/base/api/v1',
    );
  });

  it('rejects invalid or credentialed URLs', () => {
    expect(() => normalizeBaseUrl('')).toThrow(FlagsmithAdapterError);
    expect(() => normalizeBaseUrl('not a url')).toThrow(FlagsmithAdapterError);
    expect(() => normalizeBaseUrl('ftp://self.example')).toThrow(FlagsmithAdapterError);
    expect(() => normalizeBaseUrl('https://user:pass@self.example')).toThrow(FlagsmithAdapterError);
  });
});

describe('readTokenFromEnv', () => {
  it('reads FLAGSMITH_TOKEN and trims whitespace', () => {
    expect(readTokenFromEnv({ FLAGSMITH_TOKEN: `  ${TOKEN}  ` })).toBe(TOKEN);
  });

  it('throws a redacted configuration error when missing', () => {
    expect(() => readTokenFromEnv({})).toThrow(/FLAGSMITH_TOKEN is required/);
  });
});

describe('FlagsmithHttpClient', () => {
  it('sends the exact Api-Key authorization header on GET requests', async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => jsonResponse({ ok: true }));
    const client = clientWith(fetchImpl);

    await expect(client.getJson('/projects/', (raw) => raw)).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://api.flagsmith.com/api/v1/projects/');
    expect(init?.method).toBe('GET');
    expect(init?.headers).toMatchObject({ Authorization: `Api-Key ${TOKEN}` });
    expect(init?.signal).toBeDefined();
  });

  it('follows paginated next links and combines results', async () => {
    const first = {
      count: 2,
      next: 'https://api.flagsmith.com/api/v1/projects/42/features/?page=2',
      previous: null,
      results: [{ id: 1 }],
    };
    const second = { count: 2, next: null, previous: null, results: [{ id: 2 }] };
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(jsonResponse(first))
      .mockResolvedValueOnce(jsonResponse(second));
    const client = clientWith(fetchImpl);

    const results = await client.getAllPages(
      '/projects/42/features/',
      { page_size: 1 },
      (raw) => raw as { id: number },
    );
    expect(results).toEqual([{ id: 1 }, { id: 2 }]);
    expect(fetchImpl.mock.calls[1]?.[0]).toContain('page=2');
  });

  it('rejects a pagination URL outside the configured API base', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ count: 1, next: 'https://evil.example/api/v1/features/?page=2', results: [] }),
    );
    const client = clientWith(fetchImpl);

    await expect(client.getAllPages('/features/', {}, (raw) => raw)).rejects.toMatchObject({
      kind: 'invalid_response',
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not retry 401, 403 or 404 responses', async () => {
    for (const [status, kind] of [
      [401, 'authentication'],
      [403, 'authorization'],
      [404, 'not_found'],
    ] as const) {
      const fetchImpl = vi.fn(async () => jsonResponse({ detail: 'no' }, status));
      const client = clientWith(fetchImpl, { maxRetries: 2 });
      await expect(client.getJson('/projects/', (raw) => raw)).rejects.toMatchObject({ kind });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it('retries rate limits and server errors with bounded attempts', async () => {
    const limited = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(jsonResponse({ detail: 'slow down' }, 429))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    await expect(
      clientWith(limited, { maxRetries: 2 }).getJson('/projects/', (raw) => raw),
    ).resolves.toEqual({
      ok: true,
    });
    expect(limited).toHaveBeenCalledTimes(2);

    const failing = vi.fn(async () => jsonResponse({ detail: 'boom' }, 503));
    await expect(
      clientWith(failing, { maxRetries: 2 }).getJson('/projects/', (raw) => raw),
    ).rejects.toMatchObject({
      kind: 'server',
    });
    expect(failing).toHaveBeenCalledTimes(3);
  });

  it('maps timeout, network and malformed JSON failures to typed errors', async () => {
    const timeout = vi.fn(async () => {
      throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    });
    await expect(clientWith(timeout).getJson('/projects/', (raw) => raw)).rejects.toMatchObject({
      kind: 'timeout',
    });

    const network = vi.fn(async () => {
      throw new Error('socket closed');
    });
    await expect(clientWith(network).getJson('/projects/', (raw) => raw)).rejects.toMatchObject({
      kind: 'network',
    });

    const malformed = vi.fn(async () => new Response('{bad json', { status: 200 }));
    await expect(clientWith(malformed).getJson('/projects/', (raw) => raw)).rejects.toMatchObject({
      kind: 'invalid_response',
    });
  });

  it('redacts the token from errors and their serialized form', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error(`request failed while using ${TOKEN}`);
    });
    const error = (await clientWith(fetchImpl)
      .getJson('/projects/', (raw) => raw)
      .catch((caught: unknown) => caught)) as FlagsmithAdapterError;

    expect(error).toBeInstanceOf(FlagsmithAdapterError);
    expect(error.message).not.toContain(TOKEN);
    expect(error.message).toContain('[REDACTED]');
    expect(JSON.stringify(error.toJSON())).not.toContain(TOKEN);
  });
});
