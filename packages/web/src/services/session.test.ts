import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetActiveProject } from './activeProject.js';
import { api } from './apiClient.js';
import { clearScanCache } from './scanApi.js';
import { signOut } from './session.js';

vi.mock('./activeProject.js', () => ({ forgetActiveProject: vi.fn() }));
vi.mock('./scanApi.js', () => ({ clearScanCache: vi.fn() }));
vi.mock('./apiClient.js', () => ({ api: { logout: vi.fn() } }));

describe('signOut', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ends the server session and clears everything remembered locally', async () => {
    vi.mocked(api.logout).mockResolvedValue({ ok: true });

    expect(await signOut()).toEqual({ serverSessionEnded: true });
    expect(api.logout).toHaveBeenCalledTimes(1);
    expect(clearScanCache).toHaveBeenCalledTimes(1);
    expect(forgetActiveProject).toHaveBeenCalledTimes(1);
  });

  it('still clears local state when the API cannot be reached', async () => {
    vi.mocked(api.logout).mockRejectedValue(new Error('network down'));

    expect(await signOut()).toEqual({ serverSessionEnded: false });
    expect(clearScanCache).toHaveBeenCalledTimes(1);
    expect(forgetActiveProject).toHaveBeenCalledTimes(1);
  });
});
