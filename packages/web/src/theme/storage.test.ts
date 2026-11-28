import { describe, expect, it } from 'vitest';
import { parseTheme, readTheme, THEME_STORAGE_KEY, writeTheme, type Theme } from './storage.js';

function fakeStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(THEME_STORAGE_KEY, initial);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}

describe('theme storage', () => {
  it('defaults to dark for missing, invalid, and OS-like values', () => {
    expect(parseTheme(null)).toBe('dark');
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('system')).toBe('dark');
    expect(readTheme(fakeStorage())).toBe('dark');
    expect(readTheme(fakeStorage('garbage'))).toBe('dark');
  });

  it('restores a saved light preference', () => {
    expect(readTheme(fakeStorage('light'))).toBe('light');
  });

  it('round-trips a preference', () => {
    const storage = fakeStorage();
    writeTheme('light' as Theme, storage);
    expect(storage.values.get(THEME_STORAGE_KEY)).toBe('light');
    expect(readTheme(storage)).toBe('light');
  });

  it('survives storage errors', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readTheme(broken)).toBe('dark');
    expect(() => writeTheme('light', broken)).not.toThrow();
  });
});
