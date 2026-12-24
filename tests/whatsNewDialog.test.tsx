// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "../src/i18n/LanguageProvider";
import { currentRelease, previousReleases } from "../src/updates/releaseNotes";
import { WhatsNewDialog } from "../src/updates/WhatsNewDialog";

vi.mock("../src/updates/releaseNotes", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/updates/releaseNotes")>();
  return { ...real, previousReleases: real.previousReleases.slice(0, 5) };
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
const entries = previousReleases.slice();
const open = () => act(() => root.render(
  <LanguageProvider><WhatsNewDialog onClose={vi.fn()} /></LanguageProvider>
));
const summaries = () => Array.from(document.querySelectorAll(".release-history summary"),
  (item) => item.textContent?.split(" · ")[0]);
const toggle = () => document.querySelector<HTMLButtonElement>(".release-history__toggle");

beforeEach(() => {
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  previousReleases.splice(0, previousReleases.length, ...entries);
});

it("keeps the current release separate and reveals older entries on demand", () => {
  open();
  const versions = entries.map((item) => item.version);
  expect(document.querySelector(".app-dialog__header")?.textContent).toContain(currentRelease.version);
  expect(summaries()).toEqual(versions.slice(0, 3));
  expect(toggle()?.textContent).toBe("展开更早版本 (2)");
  act(() => toggle()!.click());
  expect(summaries()).toEqual(versions);
  expect(toggle()?.getAttribute("aria-expanded")).toBe("true");
  act(() => toggle()!.click());
  expect(summaries()).toEqual(versions.slice(0, 3));
  act(() => toggle()!.click());
  act(() => root.render(null));
  open();
  expect(summaries()).toEqual(versions.slice(0, 3));
});

it.each([0, 1, 3])("omits the toggle for %i previous releases", (count) => {
  previousReleases.splice(count);
  open();
  expect(summaries()).toHaveLength(count);
  expect(toggle()).toBeNull();
  expect(Boolean(document.querySelector(".release-history"))).toBe(count > 0);
});
