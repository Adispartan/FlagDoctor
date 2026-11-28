import { describe, expect, it } from 'vitest';
import {
  parseSidebarState,
  readSidebarState,
  SIDEBAR_STORAGE_KEY,
  writeSidebarState,
} from './sidebarPreference.js';

function fakeStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(SIDEBAR_STORAGE_KEY, initial);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}

describe('sidebar preference', () => {
  it('defaults to expanded for missing or invalid values', () => {
    expect(parseSidebarState(null)).toBe('expanded');
    expect(parseSidebarState('wide')).toBe('expanded');
    expect(readSidebarState(fakeStorage())).toBe('expanded');
  });

  it('restores a saved collapsed state', () => {
    expect(readSidebarState(fakeStorage('collapsed'))).toBe('collapsed');
  });

  it('round-trips a preference', () => {
    const storage = fakeStorage();
    writeSidebarState('collapsed', storage);
    expect(storage.values.get(SIDEBAR_STORAGE_KEY)).toBe('collapsed');
    expect(readSidebarState(storage)).toBe('collapsed');
  });

  it('survives blocked storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readSidebarState(blocked)).toBe('expanded');
    expect(() => writeSidebarState('collapsed', blocked)).not.toThrow();
  });
});
