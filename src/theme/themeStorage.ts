import { DEFAULT_THEME_ID } from "./themes";
import { DEFAULT_APPEARANCE, THEME_IDS, type AppearanceMode, type ThemeId } from "./types";

export const APPEARANCE_STORAGE_KEY = "nyaworks.appearance.v1";
export const THEME_STORAGE_KEY = "nyaworks.theme.v1";

interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function themeStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && THEME_IDS.includes(value as ThemeId);
}

export function readStoredTheme(storage?: ThemeStorage): ThemeId {
  if (!storage) {
    return DEFAULT_THEME_ID;
  }

  try {
    const storedValue = storage.getItem(THEME_STORAGE_KEY);
    return isThemeId(storedValue) ? storedValue : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function writeStoredTheme(
  themeId: ThemeId,
  storage?: ThemeStorage
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // CEP can run with storage disabled. The active session still keeps the theme.
  }
}

export function readStoredAppearance(storage?: ThemeStorage): AppearanceMode {
  try {
    return storage?.getItem(APPEARANCE_STORAGE_KEY) === "light" ? "light" : DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function writeStoredAppearance(mode: AppearanceMode, storage?: ThemeStorage): void {
  try {
    storage?.setItem(APPEARANCE_STORAGE_KEY, mode);
  } catch {
    // The current window can still switch appearance when storage is unavailable.
  }
}
