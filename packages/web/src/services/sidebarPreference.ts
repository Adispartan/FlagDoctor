export type SidebarState = 'expanded' | 'collapsed';

export const SIDEBAR_STORAGE_KEY = 'flagdoctor-sidebar-state';

interface ReadableStorage {
  readonly getItem: (key: string) => string | null;
}

interface WritableStorage {
  readonly setItem: (key: string, value: string) => void;
}

export function parseSidebarState(value: unknown): SidebarState {
  return value === 'collapsed' ? 'collapsed' : 'expanded';
}

export function readSidebarState(storage?: ReadableStorage): SidebarState {
  try {
    return parseSidebarState(storage?.getItem(SIDEBAR_STORAGE_KEY) ?? null);
  } catch {
    return 'expanded';
  }
}

export function writeSidebarState(state: SidebarState, storage?: WritableStorage): void {
  try {
    storage?.setItem(SIDEBAR_STORAGE_KEY, state);
  } catch {
    // Preference is cosmetic; failure must not break navigation.
  }
}

export function browserStorage(): (ReadableStorage & WritableStorage) | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
