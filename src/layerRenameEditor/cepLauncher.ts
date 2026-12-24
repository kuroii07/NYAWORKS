export const LAYER_RENAME_EDITOR_EXTENSION_ID =
  "com.kuroii.nyaworks.layer-rename-editor";

interface CepRuntime {
  requestOpenExtension?(extensionId: string, params: string): void;
  getExtensions?(extensionIds?: string): string | unknown;
}

export type LayerRenameOpenResult = "modeless" | "unavailable";

function hasRegisteredExtension(runtime: CepRuntime): boolean | null {
  if (typeof runtime.getExtensions !== "function") return null;
  try {
    const raw = runtime.getExtensions(JSON.stringify([LAYER_RENAME_EDITOR_EXTENSION_ID]));
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return null;
    return parsed.some((extension) =>
      extension && typeof extension === "object" &&
      (extension as { id?: unknown }).id === LAYER_RENAME_EDITOR_EXTENSION_ID
    );
  } catch {
    return null;
  }
}

export function openLayerRenameEditor(): LayerRenameOpenResult {
  const runtime = (typeof window === "undefined"
    ? undefined
    : (window as unknown as { __adobe_cep__?: CepRuntime }).__adobe_cep__);
  if (!runtime?.requestOpenExtension) return "unavailable";
  if (hasRegisteredExtension(runtime) === false) return "unavailable";
  try {
    runtime.requestOpenExtension(LAYER_RENAME_EDITOR_EXTENSION_ID, "");
    return "modeless";
  } catch {
    return "unavailable";
  }
}
