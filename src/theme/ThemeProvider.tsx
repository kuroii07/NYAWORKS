import {
  createContext, useContext, useLayoutEffect, useMemo, useState, type PropsWithChildren
} from "react";
import { readStoredGeneralSettings } from "../settings/generalSettingsStorage";
import { DEFAULT_THEME_ID, themeFor } from "./themes";
import { readStoredAppearance, readStoredTheme, themeStorage, writeStoredAppearance, writeStoredTheme } from "./themeStorage";
import { DEFAULT_APPEARANCE, type AppearanceMode, type ThemeDefinition, type ThemeId } from "./types";
import { applyTheme } from "./applyTheme";
import "./appearance.css";

interface ThemeContextValue {
  themeId: ThemeId;
  theme: ThemeDefinition;
  appearance: AppearanceMode;
  setTheme: (themeId: ThemeId) => void;
  setAppearance: (mode: AppearanceMode) => void;
  setWindowBrightness: (value: number) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProps {
  // Only the main panel owns the stored preferences. Modeless windows receive
  // live changes without writing their initial (possibly stale) snapshot back.
  panelBrightness?: number;
}

export function ThemeProvider({ children, panelBrightness }: PropsWithChildren<ThemeProps>) {
  const storage = themeStorage();
  const [themeId, setTheme] = useState(() => readStoredTheme(storage));
  const [appearance, setAppearance] = useState(() => readStoredAppearance(storage));
  const [windowBrightness, setWindowBrightness] = useState(
    () => panelBrightness ?? readStoredGeneralSettings(storage).interfaceBrightness
  );
  const theme = themeFor(themeId, appearance);
  const brightness = panelBrightness ?? windowBrightness;
  const isPanel = panelBrightness !== undefined;

  useLayoutEffect(() => {
    applyTheme(theme, appearance, brightness);
  }, [theme, appearance, brightness]);

  useLayoutEffect(() => {
    if (!isPanel) return;
    writeStoredTheme(themeId, storage);
    writeStoredAppearance(appearance, storage);
  }, [isPanel, themeId, appearance, storage]);

  const value = useMemo<ThemeContextValue>(() => ({
    themeId, theme, appearance, setTheme, setAppearance, setWindowBrightness,
    resetTheme() {
      setTheme(DEFAULT_THEME_ID);
      setAppearance(DEFAULT_APPEARANCE);
    }
  }), [themeId, theme, appearance]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}
