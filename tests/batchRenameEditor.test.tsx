// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ActionServiceProvider } from "../src/actions/ActionServiceProvider";
import { LanguageProvider } from "../src/i18n/LanguageProvider";
import { BatchRenameEditor } from "../src/layerRenameEditor/BatchRenameEditor";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;
afterEach(() => act(() => root.unmount()));

async function renderEditor(onClose?: () => void) {
  const run = vi.fn(async () => ({
    success: true, message: "",
    data: { token: "1-1", compName: "Test", rows: [
      { id: 1, index: 1, name: "Light", selected: true, locked: false },
      { id: 2, index: 2, name: "Camera", selected: false, locked: false }
    ] }
  }));
  root = createRoot(container);
  await act(async () => {
    root.render(<LanguageProvider>
      <ActionServiceProvider service={{ run }}>
        <BatchRenameEditor onClose={onClose} />
      </ActionServiceProvider>
    </LanguageProvider>);
  });
  return run;
}

it("groups refresh and close in the overlay header without applying a rename", async () => {
  const close = vi.fn();
  const run = await renderEditor(close);
  const actions = container.querySelectorAll("header .rename-editor__actions button");
  expect(Array.from(actions, button => button.getAttribute("aria-label"))).toEqual(["刷新选区", "关闭"]);
  await act(async () => (actions[0] as HTMLButtonElement).click());
  expect(run).toHaveBeenCalledTimes(2);
  expect(close).not.toHaveBeenCalled();
  await act(async () => (actions[1] as HTMLButtonElement).click());
  expect(close).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledTimes(2);
});

it("uses the native window close control and keeps the action outside the scrolling preview", async () => {
  await renderEditor();
  expect(container.querySelectorAll("header button")).toHaveLength(1);
  expect(container.querySelectorAll(".rename-editor__body li")).toHaveLength(1);
  const apply = container.querySelector<HTMLButtonElement>("footer button")!;
  expect(apply.disabled).toBe(true);
  await act(async () => container.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(container.querySelector("li strong")?.textContent).toBe("Light01");
  expect(container.querySelector("footer .rename-editor__note")).toBeTruthy();
  expect(apply.disabled).toBe(false);
});
