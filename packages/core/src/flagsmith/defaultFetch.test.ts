import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlagsmithHttpClient } from '@flagdoctor/core';

describe('default fetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is never invoked as a method of the client (Workers throw "Illegal invocation")', async () => {
    let receiver: unknown = 'unset';
    vi.stubGlobal('fetch', function (this: unknown) {
      receiver = this;
      return Promise.resolve(
        new Response(JSON.stringify({ results: [] }), {
          headers: { 'content-type': 'application/json' },
        }),
      );
    });
    const client = new FlagsmithHttpClient({
      baseUrl: 'https://api.flagsmith.com/api/v1',
      token: 't',
      timeoutMs: 1000,
      maxRetries: 0,
      retryDelayMs: 0,
    });
    await client.getJson('/projects/', (raw) => raw);
    expect(receiver === undefined || receiver === globalThis).toBe(true);
  });
});
