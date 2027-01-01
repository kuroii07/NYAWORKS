import { useLayoutEffect } from "react";
import { type TextEditorAppearanceBridge } from "../host/textEditorAppearanceBridge";
import { LANGUAGE_STORAGE_KEY, readStoredLanguage } from "../i18n/languageStorage";
import { type LanguageId } from "../i18n/languages";
import { GENERAL_SETTINGS_STORAGE_KEY, readStoredGeneralSettings } from "../settings/generalSettingsStorage";
import { startTextEditorAppearanceSubscriber } from "../textLayerEditor/appearanceSync";
import { useTheme } from "./ThemeProvider";
import { APPEARANCE_STORAGE_KEY, THEME_STORAGE_KEY, readStoredAppearance, readStoredTheme, themeStorage } from "./themeStorage";

export function useWindowAppearance(setLanguage?: (value: LanguageId) => void, bridge?: TextEditorAppearanceBridge) {
  const { setTheme, setAppearance, setWindowBrightness } = useTheme();
  useLayoutEffect(() => {
    // file:// panels can have separate storage partitions. CEP events cover
    // these, while storage events cover same-origin windows and the preview.
    const stop = startTextEditorAppearanceSubscriber((value) => {
      setTheme(value.themeId);
      setLanguage?.(value.languageId);
      if (value.appearance) setAppearance(value.appearance);
      if (value.brightness !== undefined) setWindowBrightness(value.brightness);
    }, bridge);
    function onStorage({ key }: StorageEvent) {
      const store = themeStorage();
      if (key === THEME_STORAGE_KEY) setTheme(readStoredTheme(store));
      if (key === APPEARANCE_STORAGE_KEY) setAppearance(readStoredAppearance(store));
      if (key === LANGUAGE_STORAGE_KEY) setLanguage?.(readStoredLanguage(store));
      if (key === GENERAL_SETTINGS_STORAGE_KEY) setWindowBrightness(readStoredGeneralSettings(store).interfaceBrightness);
    }
    window.addEventListener("storage", onStorage);
    return () => {
      stop();
      window.removeEventListener("storage", onStorage);
    };
  }, [bridge, setTheme, setAppearance, setWindowBrightness, setLanguage]);
}

export function WindowAppearance() {
  useWindowAppearance();
  return null;
}
