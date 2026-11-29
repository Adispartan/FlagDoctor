import { forgetActiveProject } from './activeProject.js';
import { api } from './apiClient.js';
import { clearScanCache } from './scanApi.js';

/**
 * Ends the session. The server call is best effort: even if the API is unreachable the
 * browser must still forget the user, so local state is always cleared.
 */
export async function signOut(): Promise<{ serverSessionEnded: boolean }> {
  let serverSessionEnded = true;
  try {
    await api.logout();
  } catch {
    serverSessionEnded = false;
  }
  clearScanCache();
  forgetActiveProject();
  return { serverSessionEnded };
}
