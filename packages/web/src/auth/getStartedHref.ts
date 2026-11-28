import type { AuthStatus } from './types.js';

/** Signed-in users resume onboarding; everyone else starts at sign-up. */
export function getStartedHref(status: AuthStatus): string {
  return status === 'authenticated' ? '/onboarding/user' : '/signup';
}
