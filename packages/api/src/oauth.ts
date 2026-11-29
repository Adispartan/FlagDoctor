import type { FetchLike } from '@flagdoctor/core';
import type { ApiConfig, OAuthProviderName } from './config.js';
import type { OAuthProvider } from './store-types.js';

export interface ProviderIdentity {
  readonly id: string;
  readonly displayName: string;
}

export interface ProviderRepository {
  readonly id: string;
  readonly fullName: string;
}

export function oauthRedirectUri(config: ApiConfig, provider: OAuthProviderName): string {
  return `${config.apiPublicUrl.replace(/\/+$/, '')}/api/v1/oauth/${provider}/callback`;
}

export function buildAuthorizeUrl(
  config: ApiConfig,
  provider: OAuthProviderName,
  state: string,
): string {
  const settings = config[provider];
  const url = new URL(settings.authorizeUrl);
  url.searchParams.set('client_id', settings.clientId);
  url.searchParams.set('redirect_uri', oauthRedirectUri(config, provider));
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', settings.scopes);
  url.searchParams.set('state', state);
  if (provider === 'gitlab') url.searchParams.set('response_type', 'code');
  return url.toString();
}

async function postForm(
  url: string,
  params: Record<string, string>,
  fetchImpl: FetchLike,
): Promise<Record<string, unknown>> {
  const body = new URLSearchParams(params);
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`OAuth token request failed with HTTP ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

export async function exchangeAuthorizationCode(
  config: ApiConfig,
  provider: OAuthProviderName,
  code: string,
  fetchImpl: FetchLike = globalThis.fetch,
): Promise<string> {
  const settings = config[provider];
  const result = await postForm(
    settings.tokenUrl,
    {
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: oauthRedirectUri(config, provider),
    },
    fetchImpl,
  );
  const token = result.access_token;
  if (typeof token !== 'string' || token === '')
    throw new Error('OAuth provider returned no access token');
  return token;
}

/** The provider says the saved token is no longer valid (revoked, expired or rotated). */
export class ProviderAuthError extends Error {
  constructor(readonly provider: OAuthProviderName) {
    super(`${provider} rejected the saved access token`);
    this.name = 'ProviderAuthError';
  }
}

async function providerFetch(
  url: string,
  token: string,
  provider: OAuthProviderName,
  fetchImpl: FetchLike,
): Promise<Response> {
  const response = await fetchImpl(url, {
    headers: {
      Authorization: provider === 'github' ? `Bearer ${token}` : `Bearer ${token}`,
      Accept: 'application/json',
      'User-Agent': 'FlagDoctor',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) throw new ProviderAuthError(provider);
  if (!response.ok) throw new Error(`Provider API request failed with HTTP ${response.status}`);
  return response;
}

export async function fetchProviderIdentity(
  config: ApiConfig,
  provider: OAuthProvider,
  token: string,
  fetchImpl: FetchLike = globalThis.fetch,
): Promise<ProviderIdentity> {
  const endpoint = '/user';
  const response = await providerFetch(
    `${config[provider].apiUrl}${endpoint}`,
    token,
    provider,
    fetchImpl,
  );
  const data = (await response.json()) as Record<string, unknown>;
  const id = data.id ?? data.username ?? data.login;
  const displayName = data.login ?? data.name ?? data.username ?? id;
  if (id === undefined || id === null) throw new Error('Provider identity has no id');
  return { id: String(id), displayName: String(displayName) };
}

export async function fetchProviderRepositories(
  config: ApiConfig,
  provider: OAuthProvider,
  token: string,
  fetchImpl: FetchLike = globalThis.fetch,
): Promise<ProviderRepository[]> {
  const endpoint =
    provider === 'github'
      ? '/user/repos?per_page=100&affiliation=owner,collaborator'
      : '/projects?membership=true&per_page=100&simple=true';
  const response = await providerFetch(
    `${config[provider].apiUrl}${endpoint}`,
    token,
    provider,
    fetchImpl,
  );
  const data = (await response.json()) as unknown;
  if (!Array.isArray(data)) return [];
  return data.flatMap((item): ProviderRepository[] => {
    if (typeof item !== 'object' || item === null) return [];
    const record = item as Record<string, unknown>;
    const id = record.id;
    const fullName = provider === 'github' ? record.full_name : record.path_with_namespace;
    if (id === undefined || id === null || typeof fullName !== 'string' || fullName === '')
      return [];
    return [{ id: String(id), fullName }];
  });
}
