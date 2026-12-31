import { getCepExtensionRoot } from "../host/cepBridge";

export const isCepDevBuild =
  typeof __NYAWORKS_CEP_DEV__ !== "undefined" && __NYAWORKS_CEP_DEV__;

export type ReloadableLocation = {
  reload: () => void;
};

type ReloadableCepEnvironment = {
  __adobe_cep__?: {
    evalScript: (script: string, callback: (result: string) => void) => void;
    getSystemPath?: (pathType: string) => string;
  };
};

export function reloadCepHostScript(
  environment: ReloadableCepEnvironment =
    typeof window === "undefined"
      ? {}
      : (window as unknown as ReloadableCepEnvironment)
): Promise<boolean> {
  const runtime = environment.__adobe_cep__;
  const root = getCepExtensionRoot(environment);
  if (!runtime?.evalScript || !root) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    try {
      const path = encodeURIComponent(root);
      // The in-memory panel can be older than the files on disk. Verify that
      // this evaluation installed a fresh Host API, even on same-version reloads.
      const script = `(function(){try{
        var previous = $.global.NYAWORKS;
        var file = new File(decodeURIComponent("${path}") + "/host/index.jsx");
        if (!file.exists) return '{"ok":false}';
        $.evalFile(file);
        var host = $.global.NYAWORKS;
        var ok = !!host && host !== previous &&
          typeof host.getHostRevision === "function" &&
          typeof host.getActionContext === "function" &&
          typeof host.runLayerRename === "function" &&
          typeof host.runComposition === "function" &&
          typeof host.runLayerTool === "function" &&
          typeof host.runLayerLocks === "function" &&
          typeof host.runLayerSelection === "function";
        return ok ? '{"ok":true}' : '{"ok":false}';
      }catch(error){return '{"ok":false}';}}())`;
      runtime.evalScript(script, (result) => {
        try {
          resolve((JSON.parse(result) as { ok?: unknown }).ok === true);
        } catch {
          resolve(false);
        }
      });
    } catch {
      resolve(false);
    }
  });
}

export async function reloadCepPanel(
  locationLike: ReloadableLocation = window.location,
  environment: ReloadableCepEnvironment =
    typeof window === "undefined"
      ? {}
      : (window as unknown as ReloadableCepEnvironment)
): Promise<boolean> {
  const runtime = environment.__adobe_cep__;
  if (runtime?.evalScript && !await reloadCepHostScript(environment)) return false;
  locationLike.reload();
  return true;
}
