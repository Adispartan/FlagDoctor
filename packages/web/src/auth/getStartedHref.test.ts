import { describe, expect, it } from 'vitest';
import { getStartedHref } from './getStartedHref.js';

describe('getStartedHref', () => {
  it('sends signed-in users to user onboarding', () => {
    expect(getStartedHref('authenticated')).toBe('/onboarding/user');
  });

  it('sends signed-out and still-checking users to signup', () => {
    expect(getStartedHref('anonymous')).toBe('/signup');
    expect(getStartedHref('checking')).toBe('/signup');
  });
});
