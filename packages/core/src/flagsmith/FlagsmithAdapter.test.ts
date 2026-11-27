import { describe, expect, it, vi } from 'vitest';
import { FlagsmithAdapter, type FetchLike } from '@flagdoctor/core';
import {
  environmentsFixture,
  featurePageOne,
  featurePageTwo,
  featureStatesFixture,
  projectsFixture,
} from '../../test/fixtures/api-responses.js';

const TOKEN = 'adapter-test-token';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function routeFetch(overrides: Record<string, unknown> = {}): {
  fetchImpl: FetchLike;
  urls: string[];
  headers: Record<string, string>[];
} {
  const urls: string[] = [];
  const headers: Record<string, string>[] = [];
  const responses: Record<string, unknown> = {
    '/api/v1/projects/': projectsFixture.results,
    '/api/v1/environments/': environmentsFixture,
    '/api/v1/projects/42/features/': featurePageOne,
    '/api/v1/projects/42/features/?page=2&page_size=2': featurePageTwo,
    '/api/v1/environments/env_client_key_prod/featurestates/': featureStatesFixture,
    ...overrides,
  };

  const fetchImpl: FetchLike = async (input, init) => {
    const url = String(input);
    urls.push(url);
    headers.push({
      authorization: String(
        (init?.headers as Record<string, string> | undefined)?.Authorization ?? '',
      ),
    });
    const path = new URL(url).pathname + new URL(url).search;
    const body = responses[path] ?? responses[new URL(url).pathname];
    if (body === undefined) return jsonResponse({ detail: 'Not found' }, 404);
    return jsonResponse(body);
  };

  return { fetchImpl, urls, headers };
}

describe('FlagsmithAdapter', () => {
  it('uses read-only Management API routes and returns a normalized snapshot', async () => {
    const { fetchImpl, urls, headers } = routeFetch();
    const adapter = new FlagsmithAdapter({
      token: TOKEN,
      project: 'payments',
      environment: 'production',
      fetchImpl,
      retryDelayMs: 0,
    });

    const snapshot = await adapter.fetchSnapshot();

    expect(urls).toEqual([
      'https://api.flagsmith.com/api/v1/projects/',
      'https://api.flagsmith.com/api/v1/environments/?project=42',
      'https://api.flagsmith.com/api/v1/projects/42/features/?page_size=100',
      'https://api.flagsmith.com/api/v1/projects/42/features/?page=2&page_size=2',
      'https://api.flagsmith.com/api/v1/environments/env_client_key_prod/featurestates/',
    ]);
    expect(headers.length).toBe(5);
    expect(headers.every((entry) => entry.authorization === `Api-Key ${TOKEN}`)).toBe(true);
    expect(snapshot.project).toEqual({
      id: 42,
      name: 'payments',
      uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    });
    expect(snapshot.environment.key).toBe('env_client_key_prod');
    expect(Object.keys(snapshot.features)).toEqual(['new_checkout', 'legacy_banner', 'pricing_v2']);
    expect(snapshot.features.new_checkout?.environments.env_client_key_prod?.value).toBe(
      'variant-a',
    );
  });

  it('supports numeric project identifiers and environment api keys', async () => {
    const { fetchImpl } = routeFetch();
    const adapter = new FlagsmithAdapter({
      token: TOKEN,
      project: 42,
      environment: 'env_client_key_prod',
      fetchImpl,
      retryDelayMs: 0,
    });
    await expect(adapter.fetchSnapshot()).resolves.toMatchObject({
      project: { id: 42 },
      environment: { key: 'env_client_key_prod' },
    });
  });

  it('reports missing project or environment as typed errors', async () => {
    const { fetchImpl } = routeFetch();
    const missingProject = new FlagsmithAdapter({
      token: TOKEN,
      project: 'does-not-exist',
      environment: 'production',
      fetchImpl,
    });
    await expect(missingProject.fetchSnapshot()).rejects.toMatchObject({ kind: 'not_found' });

    const missingEnvironment = new FlagsmithAdapter({
      token: TOKEN,
      project: 42,
      environment: 'staging',
      fetchImpl,
    });
    await expect(missingEnvironment.fetchSnapshot()).rejects.toMatchObject({ kind: 'not_found' });
  });

  it('rejects an empty token without exposing it', () => {
    expect(
      () => new FlagsmithAdapter({ token: '', project: 42, environment: 'production' }),
    ).toThrow(/must not be empty/);
  });

  it('does not serialize the token into adapter errors', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ detail: 'denied' }, 401));
    const adapter = new FlagsmithAdapter({
      token: TOKEN,
      project: 42,
      environment: 'production',
      fetchImpl,
      maxRetries: 0,
    });
    const error = await adapter.fetchSnapshot().catch((caught: unknown) => caught);
    expect(JSON.stringify(error)).not.toContain(TOKEN);
  });
});
