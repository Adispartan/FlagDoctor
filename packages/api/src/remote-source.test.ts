import { describe, expect, it } from 'vitest';
import { cloneUrlFor, gitBaseUrl, validateFullName } from './remote-source.js';

describe('remote source URLs', () => {
  it('derives hosted and self-hosted git base URLs from REST API URLs', () => {
    expect(gitBaseUrl('github', 'https://api.github.com')).toBe('https://github.com');
    expect(gitBaseUrl('github', 'https://github.example/api/v3')).toBe('https://github.example');
    expect(gitBaseUrl('gitlab', 'https://gitlab.com/api/v4')).toBe('https://gitlab.com');
    expect(gitBaseUrl('gitlab', 'https://gitlab.example/api/v4')).toBe('https://gitlab.example');
  });

  it('builds clone URLs including GitLab subgroups', () => {
    expect(cloneUrlFor('github', 'https://api.github.com', 'acme/shop')).toBe(
      'https://github.com/acme/shop.git',
    );
    expect(cloneUrlFor('gitlab', 'https://gitlab.com/api/v4', 'acme/team/shop')).toBe(
      'https://gitlab.com/acme/team/shop.git',
    );
  });

  it('rejects repository names that could escape the provider path or inject shell syntax', () => {
    for (const name of [
      'shop',
      '../secret',
      'acme/..',
      'acme/shop;id',
      'acme/shop$(id)',
      '/acme',
    ]) {
      expect(() => validateFullName(name)).toThrow();
    }
  });
});
