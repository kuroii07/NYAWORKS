import type { LanguageId } from "../i18n/languages";

export interface ReleaseNoteSections {
  features: readonly string[];
  improvements: readonly string[];
  fixes: readonly string[];
}

export interface BundledRelease {
  version: string;
  releaseDate: string;
  notes: Record<LanguageId, ReleaseNoteSections>;
}

export interface ReleaseInfo {
  tagName: string;
  title: string;
  body: string;
  htmlUrl: string;
  prerelease: boolean;
}
