import releases from "./releases.json";
import type { BundledRelease } from "./types";

export const [currentRelease, ...previousReleases]: BundledRelease[] = releases;
