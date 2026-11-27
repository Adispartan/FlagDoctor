import { describe, expect, it } from 'vitest';
import type { FetchLike } from './client.js';
import { FlagsmithDiscovery } from './discovery.js';

const TOKEN = 'discovery-test-token';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeFetch(): { fetchImpl: FetchLike; authorizations: string[]; urls: string[] } {
  const authorizations: string[] = [];
  const urls: string[] = [];
  const fetchImpl: FetchLike = async (input, init) => {
    authorizations.push(
      String((init?.headers as Record<string, string> | undefined)?.Authorization ?? ''),
    );
    const url = new URL(String(input));
    urls.push(url.toString());
    if (url.pathname === '/api/v1/projects/') {
      return jsonResponse([
        { id: 7, uuid: 'uuid-7', name: 'Seven', organisation: 1 },
        { id: 8, uuid: null, name: 'Eight', organisation: 1 },
      ]);
    }
    if (url.pathname === '/api/v1/environments/') {
      if (url.searchParams.get('project') === null) {
        return jsonResponse({ detail: 'Invalid or missing value for project parameter.' }, 400);
      }
      return jsonResponse({
        count: 3,
        next: null,
        previous: null,
        results: [
          { id: 1, name: 'Development', api_key: 'dev-key', project: 7 },
          { id: 2, name: 'Production', api_key: 'prod-key', project: 7 },
          { id: 3, name: 'Other', api_key: 'other-key', project: 8 },
        ],
      });
    }
    return jsonResponse({ detail: 'Not found' }, 404);
  };
  return { fetchImpl, authorizations, urls };
}

describe('FlagsmithDiscovery', () => {
  it('lists normalized projects with read-only API-key requests', async () => {
    const { fetchImpl, authorizations } = makeFetch();
    const projects = await new FlagsmithDiscovery({
      baseUrl: 'https://api.flagsmith.com/api/v1',
      token: TOKEN,
      fetchImpl,
    }).listProjects();

    expect(projects).toEqual([
      { id: 7, name: 'Seven', uuid: 'uuid-7' },
      { id: 8, name: 'Eight', uuid: null },
    ]);
    expect(authorizations).toEqual([`Api-Key ${TOKEN}`]);
    expect(JSON.stringify(projects)).not.toContain(TOKEN);
  });

  it('lists environments with the required project parameter', async () => {
    const { fetchImpl, urls } = makeFetch();
    const discovery = new FlagsmithDiscovery({
      baseUrl: 'https://api.flagsmith.com/api/v1',
      token: TOKEN,
      fetchImpl,
    });

    const seven = await discovery.listEnvironments(7);
    expect(seven.map((environment) => environment.name)).toEqual(['Development', 'Production']);
    expect(seven[1]).toMatchObject({ id: 2, apiKey: 'prod-key', project: 7 });
    expect(urls).toContain(
      'https://api.flagsmith.com/api/v1/environments/?project=7',
    );

    const eight = await discovery.listEnvironments(8);
    expect(eight).toEqual([{ id: 3, name: 'Other', apiKey: 'other-key', project: 8 }]);
  });

  it('rejects an empty token before making any request', async () => {
    expect(
      () =>
        new FlagsmithDiscovery({
          baseUrl: 'https://api.flagsmith.com/api/v1',
          token: '   ',
        }),
    ).toThrow('must not be empty');
  });
});
