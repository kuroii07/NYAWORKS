// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionServiceProvider } from "../src/actions/ActionServiceProvider";
import type { ActionRunOptions } from "../src/actions/types";
import { LanguageProvider, useLanguage } from "../src/i18n/LanguageProvider";
import { HomePage } from "../src/pages/HomePage";
import { SettingsProvider } from "../src/settings/SettingsProvider";
import { TEXT_LAYER_EDITOR_EXTENSION_ID } from "../src/textLayerEditor/cepLauncher";
import { LANGUAGE_IDS, type LanguageId } from "../src/i18n/languages";
import { LANGUAGE_STORAGE_KEY } from "../src/i18n/languageStorage";
import { UI_COPY } from "../src/i18n/translations";
import { ToastProvider } from "../src/notifications/ToastProvider";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function LanguageSwitch() {
  const { setLanguage } = useLanguage();
  return <button data-test-language onClick={() => setLanguage("en")}>English</button>;
}

async function renderGrid(runs: Array<{ actionId: string; options?: ActionRunOptions }>, language: LanguageId = "zh-CN", notice?: string) {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: new MemoryStorage()
  });
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <LanguageProvider>
        <LanguageSwitch />
        <SettingsProvider>
          <ToastProvider>
          <ActionServiceProvider service={{
            run: async (actionId, options) => {
              runs.push({ actionId, options });
              if (actionId.startsWith("layer.tools.")) {
                const data = actionId === "layer.tools.linkParent" && !options?.layerTool
                  ? {key:"linkParent", token:"1-1", compName:"Main", rows:[{index:1,name:"A"},{index:3,name:"C"}]}
                  : {count:1};
                return { success:true, message:"ok", data };
              }
              if ((actionId==="layer.select.locked" || actionId==="layer.select.unlockAll") && !options?.unlock) {
                return {success:true,message:"list",data:{compId:77,compName:"Main",all:actionId==="layer.select.unlockAll",
                  layers:[{id:101,name:"Title #30",index:1},{id:103,name:"Title #30",index:3}]}};
              }
              return { success: true, message: "ok", ...(notice ? { data: { notice } } : {}) };
            }
          }}>
            <HomePage />
          </ActionServiceProvider>
          </ToastProvider>
        </SettingsProvider>
      </LanguageProvider>
    );
  });
  return container.querySelectorAll<HTMLButtonElement>(
    ".create-grid__layer--create .tool-button"
  );
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  document.querySelectorAll(".compact-action-menu").forEach((node) => node.remove());
  delete (window as Window & { __adobe_cep__?: unknown }).__adobe_cep__;
  root = null;
  container = null;
});

describe("HomePage layer actions", () => {
  it("routes Ctrl-click on the solo shortcut to label-based isolation", async () => {
    const runs: Array<{actionId:string;options?:ActionRunOptions}> = [];
    await renderGrid(runs);
    const solo = document.querySelector<HTMLButtonElement>('button[aria-label="独显图层"]')!;
    expect(solo.title).toContain("Ctrl");
    await act(async () => { solo.dispatchEvent(new MouseEvent("click",{bubbles:true,ctrlKey:true})); });
    await act(async () => { solo.click(); });
    expect(runs).toEqual([
      {actionId:"layer.tools.soloLayers",options:{layerModifier:"ctrl"}},
      {actionId:"layer.tools.soloLayers",options:undefined}
    ]);
  });

  it("runs duplicate directly and waits for a parent choice before applying", async () => {
    const runs: Array<{actionId:string;options?:ActionRunOptions}> = [];
    await renderGrid(runs);
    const press = async (selector:string) => {
      await act(async () => { document.querySelector<HTMLButtonElement>(selector)!.click(); });
    };
    await press('button[title="复制图层"]');
    await press('button[title="建立父子链接"]');
    expect(runs.map(r => r.actionId)).toEqual(["layer.tools.duplicateLayer","layer.tools.linkParent"]);
    const apply = ".layer-options .app-dialog__button--primary";
    expect(document.querySelector<HTMLButtonElement>(apply)?.disabled).toBe(true);
    await press(".layer-options__rows button:nth-child(2)");
    await press(apply);
    expect(runs[2]).toEqual({actionId:"layer.tools.linkParent", options:{layerTool:{token:"1-1",value:1,reverse:false}}});
    expect(document.querySelector(".layer-options")).toBeNull();
  });

  it("routes selection modes, editing, and banner shortcuts without firing an action during edits", async () => {
    const runs: Array<{actionId:string;options?:ActionRunOptions}> = [];
    await renderGrid(runs);
    const ui=(q:string)=>document.querySelector<HTMLButtonElement>(q)!;
    const press=async(q:string,options:MouseEventInit={},type="click")=>{
      await act(async()=>{ui(q).dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,...options}));});
    };
    await press('.mode-switch button[title="选择"]');
    for(const key of [{},{shiftKey:true},{altKey:true},{ctrlKey:true}]) await press('[data-selection=text]',key);
    expect(runs.map(r=>r.options?.selectionMode)).toEqual(["replace","add","remove","filter"]);
    await press('[data-selection=all]',{altKey:true});
    expect(runs[4].actionId).toBe("layer.select.invert");
    await press('.selection-arrow');
    await press('.sel-panel header button[title="自定义九宫格"]');
    await press('.sel-list [data-kind=video]');
    await press('.sel-save');
    expect(ui(".selection-cell button").dataset.selection).toBe("video");
    await press('.home-banner',{},"contextmenu");
    expect(ui('[data-banner-tool-id=default]').textContent).toBe("品牌Banner");
    expect(ui('.home-banner h1').textContent).toContain("让 AE 操作");
    await press('[data-banner-tool-id=selection]');
    await press('.sel-banner-bar button[title="自定义常用"]');
    await press('.sel-list [data-kind=keys]');
    await press('.sel-save');
    expect(runs).toHaveLength(5);
    await press('.sel-pins button');
    expect(runs[5].actionId).toBe("layer.select.keys");
    await press('.sel-banner-bar button:last-child');
    await press('.sel-modes button:nth-child(2)');
    await press('.sel-list [data-kind=family]');
    expect(runs[6]).toEqual({actionId:"layer.select.family",options:{selectionMode:"add"}});
  });
  it("reviews locked layers without writes and excludes hidden rows when unlocking", async () => {
    const runs: Array<{actionId:string;options?:ActionRunOptions}> = [];
    await renderGrid(runs);
    const ui=(q:string)=>document.querySelector<HTMLButtonElement>(q)!;
    const press=async(q:string)=>{await act(async()=>ui(q).click());};
    await press('.mode-switch button[title="选择"]');
    await press(".selection-arrow");
    await press(".sel-modes button:nth-child(3)");
    await press("[data-kind=locked]");
    expect(ui(".lock-actions .sel-save").disabled).toBe(true);
    await press(".lock-row input");
    expect(ui(".lock-actions .sel-save").disabled).toBe(false);
    await press(".lock-actions button");
    expect(runs).toEqual([{actionId:"layer.select.locked",options:{selectionMode:"replace"}}]);
    await press(".selection-arrow");
    await press("[data-kind=unlockAll]");
    expect(document.querySelectorAll(".lock-list input:checked")).toHaveLength(2);
    const search=document.querySelector<HTMLInputElement>(".sel-search input")!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(search,"#3");
      search.dispatchEvent(new Event("input",{bubbles:true}));
    });
    expect(document.querySelectorAll(".lock-list input:checked")).toHaveLength(1);
    await press(".lock-actions .sel-save");
    expect(runs[2]).toEqual({actionId:"layer.select.unlockAll",options:{selectionMode:"replace",unlock:{compId:77,ids:[103],select:true}}});
    expect(document.querySelector(".sel-panel")).toBeNull();
  });
  it("shows the Korean camera English-controls notice after creation", async () => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs, "ko", "camera-controls-english");
    await act(async () => buttons[5].click());
    expect(runs[0]).toMatchObject({ actionId: "layer.createCameraRig", options: { languageId: "ko" } });
    expect(container?.querySelector(".toast-item__message")?.textContent)
      .toBe(UI_COPY.ko.home.layerFeedback.cameraControlsEnglish);
  });
  it.each(LANGUAGE_IDS)("dispatches all four Null modes and retains the %s tooltip", async language => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs, language);
    expect(buttons[4].title).toBe(UI_COPY[language].home.layerActionTooltips.nullObject);
    expect(buttons[4].title).toContain("Ctrl");
    for (const modifier of ["none", "alt", "ctrl", "shift"] as const) {
      await act(async () => buttons[4].dispatchEvent(new MouseEvent("click", {
        bubbles: true, altKey: modifier === "alt", ctrlKey: modifier === "ctrl", shiftKey: modifier === "shift"
      })));
    }
    expect(runs).toEqual(["none", "alt", "ctrl", "shift"].map(layerModifier => ({
      actionId: "layer.createNull", options: { layerModifier, languageId: language }
    })));
  });
  it.each(["ja", "ko"] as const)("shows the explicit %s English-controls notice after a successful creation", async language => {
    const buttons = await renderGrid([], language, "shape-controls-english");
    await act(async () => buttons[2].click());
    expect(container?.querySelector(".toast-item__message")).not.toBeNull();
    expect(container?.querySelector(".toast-item__message")?.textContent).toBe(UI_COPY[language].home.layerFeedback.shapeControlsEnglish);
  });
  it.each(LANGUAGE_IDS)("preserves the full %s shape label and modifier tooltip", async language => {
    const buttons = await renderGrid([], language);
    expect(buttons[2].getAttribute("aria-label")).toBe(UI_COPY[language].home.toolLabels.shapeLayer);
    expect(buttons[2].getAttribute("title")).toBe(UI_COPY[language].home.layerActionTooltips.shapeLayer);
  });
  it("uses the current panel language on subsequent ordinary calls without running actions on language change", async () => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs);
    await act(async () => container?.querySelector<HTMLButtonElement>("[data-test-language]")?.click());
    expect(runs).toEqual([]);
    await act(async () => buttons[3].click());
    await act(async () => buttons[2].click());
    expect(runs).toEqual([
      { actionId: "layer.createAdjustment", options: { layerModifier: "none", languageId: "en" } },
      { actionId: "layer.createShape", options: { layerModifier: "none", languageId: "en" } }
    ]);
  });
  it("renders and routes the nine implemented actions in product order", async () => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs);
    expect(buttons).toHaveLength(9);
    for (const button of buttons) {
      await act(async () => button.click());
    }
    expect(runs).toEqual([
      { actionId: "layer.createText", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createSolid", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createShape", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createAdjustment", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createNull", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createCameraRig", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createLight", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.precomposeSelected", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.unprecomposeSelected", options: { layerModifier: "none", languageId: "zh-CN" } }
    ]);
  });

  it("routes supported modifiers and falls back to default for unsupported ones", async () => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const requestOpenExtension = vi.fn();
    (window as Window & { __adobe_cep__?: unknown }).__adobe_cep__ = {
      requestOpenExtension
    };
    const buttons = await renderGrid(runs);
    await act(async () => {
      buttons[2].dispatchEvent(new MouseEvent("click", { bubbles: true, altKey: true }));
      buttons[6].dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
      buttons[4].dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
      buttons[0].dispatchEvent(new MouseEvent("click", { bubbles: true, altKey: true }));
    });
    expect(runs).toEqual([
      { actionId: "layer.createShape", options: { layerModifier: "alt", languageId: "zh-CN" } },
      { actionId: "layer.createLight", options: { layerModifier: "ctrl", languageId: "zh-CN" } },
      { actionId: "layer.createNull", options: { layerModifier: "shift", languageId: "zh-CN" } }
    ]);
    expect(requestOpenExtension).toHaveBeenCalledWith(
      TEXT_LAYER_EDITOR_EXTENSION_ID,
      ""
    );
  });

  it("uses default behavior for combined modifiers without the removed settings mode", async () => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs);
    await act(async () => {
      buttons[2].dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        altKey: true,
        ctrlKey: true,
        shiftKey: true
      }));
      buttons[5].dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        altKey: true,
        ctrlKey: true,
        shiftKey: true
      }));
      buttons[7].dispatchEvent(new MouseEvent("click", {
        bubbles: true,
        altKey: true,
        ctrlKey: true,
        shiftKey: true
      }));
    });
    expect(runs).toEqual([
      { actionId: "layer.createShape", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.createCameraRig", options: { layerModifier: "none", languageId: "zh-CN" } },
      { actionId: "layer.precomposeSelected", options: { layerModifier: "none", languageId: "zh-CN" } }
    ]);
    expect(document.querySelector(".compact-action-menu")).toBe(null);
  });

  it.each(LANGUAGE_IDS)("routes each precompose modifier and updates its %s tooltip", async language => {
    const runs: Array<{ actionId: string; options?: ActionRunOptions }> = [];
    const buttons = await renderGrid(runs, language);
    await act(async () => {
      for (const modifier of ["alt", "ctrl", "shift"]) {
        buttons[7].dispatchEvent(new MouseEvent("click", { bubbles: true,
          altKey: modifier === "alt", ctrlKey: modifier === "ctrl", shiftKey: modifier === "shift" }));
      }
    });
    expect(runs.map(run => run.options?.layerModifier)).toEqual(["alt", "ctrl", "shift"]);
    expect(buttons[7].title).not.toContain("Alt+Ctrl+Shift");
    expect(buttons[7].title.split("\n")).toHaveLength(4);
  });

  it("exposes localized behavior tooltips without planned or disabled metadata", async () => {
    const buttons = await renderGrid([]);
    expect(buttons[2].title).toContain("Alt");
    expect(buttons[2].title).toContain("Ctrl");
    expect(buttons[2].title).toContain("Shift");
    expect(buttons[0].title).toContain("Alt");
    expect(buttons[0].title.split("\n")).toHaveLength(2);
    expect(buttons[0].title).not.toContain("Ctrl");
    expect(buttons[1].title).not.toContain("Alt");
    expect(buttons[1].title).not.toContain("Ctrl");
    expect(buttons[7].title).not.toContain("Alt+Ctrl+Shift");
    expect(buttons[7].title).toContain("Ctrl");
    expect(buttons[7].title).toContain("Shift");
    for (const button of buttons) {
      expect(button.getAttribute("aria-label")).toBeTruthy();
      expect(button.hasAttribute("aria-disabled")).toBe(false);
      expect(button.title).not.toContain("后续阶段");
    }
    const inactiveSelect = container?.querySelectorAll<HTMLButtonElement>(
      ".create-grid__layer--select .tool-button"
    ) ?? [];
    expect(Array.from(inactiveSelect).every((button) => button.tabIndex === -1)).toBe(true);
  });
});
