import type { AppearanceMode, ThemeDefinition } from "./types";

// Adjust UI colors only. A filter on #root would also change footage, guide
// frames, user-selected colors and the stacking of fixed-position dialogs.
function adjustColor(value: string, factor: number): string {
  if (factor === 1) return value;
  const hex = /^#([a-f0-9]{6})$/i.exec(value);
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([.\d]+)\)$/.exec(value);
  const channels = hex
    ? hex[1].match(/../g)!.map(c => parseInt(c, 16))
    : rgba?.slice(1, 4).map(Number);
  if (!channels) return value;
  const rgb = channels.map(c => Math.min(255, Math.round(c * factor))).join(", ");
  return rgba ? `rgba(${rgb}, ${rgba[4]})` : `rgb(${rgb})`;
}

export function applyTheme(theme: ThemeDefinition, mode: AppearanceMode, brightness: number) {
  const root = document.documentElement;
  // Disable color transitions for the mode change only. Interpolating text
  // from white to dark while the surfaces switch makes controls disappear.
  if (root.dataset.appearance && root.dataset.appearance !== mode) {
    root.dataset.switchingAppearance = "true";
  }
  root.dataset.theme = theme.id;
  root.dataset.appearance = mode;
  root.style.colorScheme = mode;

  // Give pale surfaces headroom at 110% without bleaching their borders.
  const factor = brightness / 100;
  const scale = mode === "light" && factor > 1 ? 1 + (factor - 1) * 0.35 : factor;
  const colors = {
    ...theme.tokens,
    "--nw-success": mode === "light" ? "#32651d" : "#55dba0",
    "--nw-preview-matte": mode === "light" ? "#181920" : theme.tokens["--nw-surface"],
    "--nw-preview-placeholder": mode === "light" ? "#252832" : theme.tokens["--nw-surface-strong"],
    "--nw-warning": mode === "light" ? "#854800" : "#f3bc63",
    "--nw-text-dim": mode === "light" ? theme.tokens["--nw-text-muted"] : "#6f8990"
  };
  for (const [token, value] of Object.entries(colors)) {
    root.style.setProperty(token, adjustColor(value, scale));
  }
  if (root.dataset.switchingAppearance) {
    // Resolve new colors before restoring normal hover transitions.
    void root.offsetHeight;
    delete root.dataset.switchingAppearance;
  }
  const background = root.style.getPropertyValue("--nw-bg");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", background);
}
