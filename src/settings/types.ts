import type { StartupPageId } from "../types/navigation";
import { BUILT_IN_CREATIVE_LAYOUT_ID } from "../homeLayouts/catalog";
import type { HomeLayout } from "../homeLayouts/types";
export type {
  AiConnection,
  AiConnectionDraft,
  AiFeatureRouting,
  AiGenerationPreferences,
  AiModelTarget,
  AiSettings
} from "../aiSettings/types";

export const SETTINGS_TAB_IDS = [
  "general",
  "home",
  "ai",
  "resources",
  "about"
] as const;

export type SettingsTabId = (typeof SETTINGS_TAB_IDS)[number];

export const TOOLTIP_DELAY_OPTIONS = [200, 400, 700] as const;

export type TooltipDelayMs = (typeof TOOLTIP_DELAY_OPTIONS)[number];

export const MOTION_PREFERENCES = ["standard", "reduced", "off"] as const;

export type MotionPreference = (typeof MOTION_PREFERENCES)[number];

export const HOME_CREATE_MODES = ["create", "select"] as const;
export type HomeCreateMode = (typeof HOME_CREATE_MODES)[number];

export const HOME_SPACE_MODES = ["anchor", "align"] as const;
export type HomeSpaceMode = (typeof HOME_SPACE_MODES)[number];

export interface HomeSettings {
  selectionGrid?: import("../i18n/selection").SelectionKind[];
  selectionShortcuts?: import("../i18n/selection").SelectionKind[];
  selectionBanner?: boolean;
  activeLayoutId: string;
  customLayouts: HomeLayout[];
  /** User edits to the protected built-in layout, kept under the same layout id. */
  builtInLayoutOverride?: HomeLayout;
  showQuickPanels: boolean;
  rememberPanelModes: boolean;
  defaultCreateMode: HomeCreateMode;
  defaultSpaceMode: HomeSpaceMode;
  createMode: HomeCreateMode;
  spaceMode: HomeSpaceMode;
}

export const DEFAULT_HOME_SETTINGS: HomeSettings = {
  activeLayoutId: BUILT_IN_CREATIVE_LAYOUT_ID,
  customLayouts: [],
  showQuickPanels: true,
  rememberPanelModes: true,
  defaultCreateMode: "create",
  defaultSpaceMode: "anchor",
  createMode: "create",
  spaceMode: "anchor"
};

export const MIN_INTERFACE_BRIGHTNESS = 90;
export const MAX_INTERFACE_BRIGHTNESS = 110;
export const DEFAULT_INTERFACE_BRIGHTNESS = 100;

export function clampInterfaceBrightness(value: unknown): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= MIN_INTERFACE_BRIGHTNESS &&
    value <= MAX_INTERFACE_BRIGHTNESS
    ? value
    : DEFAULT_INTERFACE_BRIGHTNESS;
}

export interface GeneralSettings {
  startupPage: StartupPageId;
  rememberLastPage: boolean;
  autoCheckUpdates: boolean;
  showWhatsNew: boolean;
  interfaceBrightness: number;
  tooltipsEnabled: boolean;
  tooltipDelayMs: TooltipDelayMs;
  motionPreference: MotionPreference;
  confirmDangerousActions: boolean;
  homeBannerEnabled: boolean;
}

export const DEFAULT_GENERAL_SETTINGS: GeneralSettings = {
  startupPage: "home",
  rememberLastPage: true,
  autoCheckUpdates: true,
  showWhatsNew: true,
  interfaceBrightness: DEFAULT_INTERFACE_BRIGHTNESS,
  tooltipsEnabled: true,
  tooltipDelayMs: 400,
  motionPreference: "standard",
  confirmDangerousActions: true,
  homeBannerEnabled: true
};
