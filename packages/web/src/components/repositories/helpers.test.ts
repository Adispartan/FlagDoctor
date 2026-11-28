import { describe, expect, it } from 'vitest';
import type { RepositoryView } from '../../services/repositoryService.js';
import {
  formatTime,
  isAlreadyAdded,
  providerOf,
  repositoryMetrics,
  splitFullName,
} from './helpers.js';

function view(overrides: Partial<RepositoryView> = {}): RepositoryView {
  return {
    id: 'repo-1',
    name: 'acme/shop',
    path: 'github · acme/shop',
    environment: 'production',
    createdAt: '2026-11-28T00:00:00.000Z',
    origin: 'registration',
    lastScanAt: null,
    latestStatus: null,
    findings: 0,
    languages: [],
    scanId: null,
    ...overrides,
  };
}

describe('repository helpers', () => {
  it('derives the four metric categories with the existing semantics', () => {
    const repositories = [
      view({ id: '1', lastScanAt: '2026-11-28T01:00:00Z', latestStatus: 'completed', findings: 3 }),
      view({ id: '2', lastScanAt: '2026-11-27T01:00:00Z', latestStatus: 'partial' }),
      view({ id: '3' }),
    ];
    expect(repositoryMetrics(repositories)).toEqual({
      total: 3,
      withActivity: 2,
      withFindings: 1,
      needsAttention: 1,
    });
  });

  it('identifies providers from repository source labels', () => {
    expect(providerOf(view())).toBe('github');
    expect(providerOf(view({ path: 'gitlab · acme/api' }))).toBe('gitlab');
    expect(providerOf(view({ path: 'repos/local-app' }))).toBe('local');
    expect(providerOf(view({ origin: 'scan', path: 'acme/shop' }))).toBe('scan');
  });

  it('prevents duplicate additions with provider-aware matching', () => {
    expect(isAlreadyAdded(view(), 'github', 'acme/shop')).toBe(true);
    expect(isAlreadyAdded(view(), 'gitlab', 'acme/shop')).toBe(false);
    expect(isAlreadyAdded(view({ origin: 'scan', path: 'acme/shop' }), 'github', 'acme/shop')).toBe(
      true,
    );
  });

  it('splits provider names and formats timestamps safely', () => {
    expect(splitFullName('acme/team/shop')).toEqual({ owner: 'acme/team', name: 'shop' });
    expect(formatTime(null)).toBe('Never scanned');
    expect(formatTime('not-a-date')).toBe('not-a-date');
  });
});
