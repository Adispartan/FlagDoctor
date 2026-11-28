export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'flagdoctor-theme';

interface ReadableStorage {
  readonly getItem: (key: string) => string | null;
}

interface WritableStorage {
  readonly setItem: (key: string, value: string) => void;
}

/** Invalid or unavailable stored values always fall back to the product default: dark. */
export function parseTheme(value: unknown): Theme {
  return value === 'light' ? 'light' : 'dark';
}

export function readTheme(storage?: ReadableStorage): Theme {
  try {
    return parseTheme(storage?.getItem(THEME_STORAGE_KEY) ?? null);
  } catch {
    return 'dark';
  }
}

export function writeTheme(theme: Theme, storage?: WritableStorage): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode, disabled cookies); theme still works in memory.
  }
}

export function browserStorage(): (ReadableStorage & WritableStorage) | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
