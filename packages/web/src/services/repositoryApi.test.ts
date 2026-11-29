import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveActiveProject } from './activeProject.js';
import { api, ApiError } from './apiClient.js';
import { addRemoteCodebases, loadRemoteRepositories } from './repositoryApi.js';

vi.mock('./activeProject.js', () => ({ resolveActiveProject: vi.fn() }));
vi.mock('./scanApi.js', () => ({ loadScans: vi.fn().mockResolvedValue([]) }));
vi.mock('./apiClient.js', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  api: {
    summary: vi.fn(),
    repositories: vi.fn(),
    selectCodebases: vi.fn(),
    deleteCodebase: vi.fn(),
  },
}));

const active = { workspaceId: 'w1', projectId: 'p1', projectName: 'Demo' };

describe('remote repository service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveActiveProject).mockResolvedValue(active);
  });

  it('lists repositories from connected, non-revoked providers only', async () => {
    vi.mocked(api.summary).mockResolvedValue({
      oauth: [
        { provider: 'github', providerAccountId: '1', revoked: false },
        { provider: 'gitlab', providerAccountId: '2', revoked: true },
      ],
    } as never);
    vi.mocked(api.repositories).mockResolvedValue({
      repositories: [{ id: '10', fullName: 'acme/shop' }],
    });

    const groups = await loadRemoteRepositories();

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      provider: 'github',
      repositories: [{ id: '10', fullName: 'acme/shop' }],
      error: null,
      needsReconnect: false,
    });
    expect(api.repositories).toHaveBeenCalledWith('w1', 'p1', 'github');
  });

  it('reports provider listing failures without hiding the other providers', async () => {
    vi.mocked(api.summary).mockResolvedValue({
      oauth: [
        { provider: 'github', providerAccountId: '1', revoked: false },
        { provider: 'gitlab', providerAccountId: '2', revoked: false },
      ],
    } as never);
    vi.mocked(api.repositories)
      .mockResolvedValueOnce({ repositories: [] })
      .mockRejectedValueOnce(new Error('Provider API unavailable'));

    const groups = await loadRemoteRepositories();

    expect(groups.map((group) => group.provider)).toEqual(['github', 'gitlab']);
    expect(groups[1]?.error).toBe('Provider API unavailable');
  });

  it('flags a provider that needs to be reconnected, keeping the server message', async () => {
    vi.mocked(api.summary).mockResolvedValue({
      oauth: [{ provider: 'github', providerAccountId: '1', revoked: false }],
    } as never);
    vi.mocked(api.repositories).mockRejectedValueOnce(
      new ApiError(409, 'oauth_reauth_required', 'GitHub no longer accepts the saved connection.'),
    );

    const [group] = await loadRemoteRepositories();

    expect(group).toMatchObject({
      provider: 'github',
      repositories: [],
      needsReconnect: true,
      error: 'GitHub no longer accepts the saved connection.',
    });
  });

  it('does not ask to reconnect for ordinary provider failures', async () => {
    vi.mocked(api.summary).mockResolvedValue({
      oauth: [{ provider: 'github', providerAccountId: '1', revoked: false }],
    } as never);
    vi.mocked(api.repositories).mockRejectedValueOnce(
      new ApiError(502, 'provider_unavailable', 'Could not list GitHub repositories right now.'),
    );

    const [group] = await loadRemoteRepositories();
    expect(group?.needsReconnect).toBe(false);
  });

  it('saves provider-aware codebase selections', async () => {
    vi.mocked(api.selectCodebases).mockResolvedValue({ ok: true });

    await addRemoteCodebases([
      { id: '10', fullName: 'acme/shop', provider: 'github' },
      { id: '20', fullName: 'acme/team/api', provider: 'gitlab' },
    ]);

    expect(api.selectCodebases).toHaveBeenCalledWith(
      'w1',
      'p1',
      [
        { id: '10', fullName: 'acme/shop', provider: 'github' },
        { id: '20', fullName: 'acme/team/api', provider: 'gitlab' },
      ],
      [],
    );
  });

  it('propagates an expired session so callers can redirect to login', async () => {
    vi.mocked(api.summary).mockResolvedValue({
      oauth: [{ provider: 'github', providerAccountId: '1', revoked: false }],
    } as never);
    vi.mocked(api.repositories).mockRejectedValueOnce(new ApiError(401, 'unauthorized', 'expired'));

    await expect(loadRemoteRepositories()).rejects.toBeInstanceOf(ApiError);
  });
});
