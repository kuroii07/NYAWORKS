import { currentRelease } from "../updates/releaseNotes";

export const PRODUCT_VERSION = currentRelease.version;
export const EXTENSION_ID = "com.kuroii.nyaworks.panel";
export const AFTER_EFFECTS_SUPPORT = "After Effects 2021+";
export const CEP_RUNTIME_SUPPORT = "CEP / CSXS 11+";
export const GITHUB_REPOSITORY_URL =
  "https://github.com/kuroii07/NYAWORKS";
export const GITHUB_RELEASES_URL =
  "https://github.com/kuroii07/NYAWORKS/releases";
export const FEISHU_DOCUMENTATION_URL =
  "https://my.feishu.cn/wiki/FeezwKTyViNhNgkqBwQc11dlnXg";
export const FEISHU_FEEDBACK_URL =
  "https://my.feishu.cn/wiki/GHwlwFP34iePl0knqj0cZBDZnVf?table=tbly1bSNZDhA4pje&view=vewZV2r5Lz";

export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

interface ExternalLinkEnvironment {
  cep?: {
    util?: {
      openURLInDefaultBrowser?: (url: string) => void;
    };
  };
  open: (url: string, target: string, features: string) => unknown;
}

export function openExternalUrl(
  url: string,
  environment?: ExternalLinkEnvironment
): boolean {
  if (!isSafeExternalUrl(url)) {
    return false;
  }

  const activeEnvironment =
    environment ??
    (typeof window === "undefined"
      ? undefined
      : {
          cep: (
            window as Window & {
              cep?: ExternalLinkEnvironment["cep"];
            }
          ).cep,
          open: window.open.bind(window)
        });

  if (!activeEnvironment) {
    return false;
  }

  const cepOpen = activeEnvironment.cep?.util?.openURLInDefaultBrowser;
  if (cepOpen) {
    cepOpen(url);
    return true;
  }

  activeEnvironment.open(url, "_blank", "noopener,noreferrer");
  return true;
}
