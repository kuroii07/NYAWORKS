import { LANGUAGE_IDS, type LanguageId } from "../i18n/languages";
import { THEME_IDS, type AppearanceMode, type ThemeId } from "../theme/types";
import { clampInterfaceBrightness } from "../settings/types";
import { evaluateHostScript, resolveEnvironment, type CepApplicationEvent, type CepEnvironment } from "./cepBridge";

const APPEARANCE_EVENT = "com.kuroii.nyaworks.appearanceChanged";

export interface TextEditorAppearance {
  themeId: ThemeId;
  languageId: LanguageId;
  // 0.3.10 and earlier only stored the palette and language.
  appearance?: AppearanceMode;
  brightness?: number;
}

export interface TextEditorAppearanceBridge {
  broadcast?: (value: TextEditorAppearance) => void;
  subscribe?: (listener: (value: TextEditorAppearance) => void) => () => void;
  writeAppearance(appearance: TextEditorAppearance): Promise<boolean>;
  readAppearance(): Promise<TextEditorAppearance | null>;
}

function encodePayload(value: unknown): string {
  return encodeURIComponent(JSON.stringify(value));
}

function parseAppearance(result: string | null): TextEditorAppearance | null {
  if (result === null) return null;
  try {
    const parsed = JSON.parse(result) as {
      ok?: unknown;
      appearance?: Partial<TextEditorAppearance>;
    };
    const appearance = parsed.appearance;
    if (
      parsed.ok !== true ||
      !appearance ||
      !THEME_IDS.includes(appearance.themeId as ThemeId) ||
      !LANGUAGE_IDS.includes(appearance.languageId as LanguageId) ||
      (appearance.appearance !== undefined && appearance.appearance !== "light" && appearance.appearance !== "dark") ||
      (appearance.brightness !== undefined && clampInterfaceBrightness(appearance.brightness) !== appearance.brightness)
    ) {
      return null;
    }
    return {
      themeId: appearance.themeId as ThemeId,
      languageId: appearance.languageId as LanguageId,
      ...(appearance.appearance !== undefined && { appearance: appearance.appearance }),
      ...(appearance.brightness !== undefined && { brightness: appearance.brightness })
    };
  } catch {
    return null;
  }
}

export function createTextEditorAppearanceBridge(
  environment?: CepEnvironment
): TextEditorAppearanceBridge {
  return {
    broadcast(value) {
      const runtime = resolveEnvironment(environment).__adobe_cep__;
      try {
        runtime?.dispatchEvent?.({
          type: APPEARANCE_EVENT, scope: "APPLICATION", appId: "AEFT",
          extensionId: "com.kuroii.nyaworks.panel",
          data: JSON.stringify({ ok: true, appearance: value })
        });
      } catch {
        // A missing CEP event channel must not prevent the persistent write.
      }
    },
    subscribe(listener) {
      const runtime = resolveEnvironment(environment).__adobe_cep__;
      const receive = (event: CepApplicationEvent) => {
        const value = parseAppearance(typeof event.data === "string" ? event.data : JSON.stringify(event.data));
        if (value) listener(value);
      };
      try {
        runtime?.addEventListener?.(APPEARANCE_EVENT, receive);
        return () => runtime?.removeEventListener?.(APPEARANCE_EVENT, receive);
      } catch {
        // The Host snapshot and browser storage channel are still available.
        return () => {};
      }
    },
    async writeAppearance(appearance) {
      const encoded = encodePayload(appearance);
      const result = await evaluateHostScript(
        `NYAWORKS.setTextEditorAppearance(${JSON.stringify(encoded)})`,
        environment
      );
      if (result === null) return false;
      try {
        return (JSON.parse(result) as { ok?: unknown }).ok === true;
      } catch {
        return false;
      }
    },

    async readAppearance() {
      return parseAppearance(
        await evaluateHostScript("NYAWORKS.getTextEditorAppearance()", environment)
      );
    }
  };
}

export const textEditorAppearanceBridge = createTextEditorAppearanceBridge();
