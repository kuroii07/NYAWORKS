// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { LanguageProvider } from "../src/i18n/LanguageProvider";
import { ResourceProvider } from "../src/resources/ResourceProvider";
import type { ResourceHostBridge } from "../src/host/resourceBridge";
import type { GlobalSearchHostBridge } from "../src/host/globalSearchBridge";
import {
  GlobalSearchProvider,
  useGlobalSearch,
  type GlobalSearchContextValue
} from "../src/search/GlobalSearchProvider";
import { ActionServiceProvider } from "../src/actions/ActionServiceProvider";
import type { ActionService } from "../src/actions/service";
import type { ResourceSettings } from "../src/resources/types";
import { writeStoredResourceSettings } from "../src/resources/resourceStorage";
import { readSearchHistory } from "../src/search/searchHistory";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

const source = {
  id: "custom:tools",
  kind: "custom" as const,
  resourceType: "script" as const,
  name: "我的脚本",
  path: "C:/Tools",
  enabled: true,
  hostVersion: null,
  status: "ready" as const,
  lastScannedAt: null,
  lastError: null
};

const resourceSettings: ResourceSettings = {
  schemaVersion: 1,
  customSources: [source],
  index: {
    resources: [{
      id: "custom:tools:quick.jsx",
      sourceId: source.id,
      resourceType: "script",
      name: "Quick Tool",
      relativePath: "Quick.jsx",
      modifiedAt: null,
      favorite: false,
      lastUsedAt: null,
      preview: { coverUri: null, loopUri: null, cacheKey: null, status: "none" }
    }],
    sourceStates: []
  }
};

function createResourceBridge(
  usedIds: string[] = [],
  useResult: Awaited<ReturnType<ResourceHostBridge["useResource"]>> = { ok: true }
): ResourceHostBridge {
  return {
    readCurrentAeSources: async () => ({
      status: "connected",
      hostVersion: "25.6",
      sources: [],
      isDevelopmentFixture: false
    }),
    scanSource: async (candidate) => ({ sourceId: candidate.id, status: "ready", resources: [] }),
    chooseDirectory: async () => ({ status: "cancelled", path: null }),
    openSourceDirectory: async () => ({ ok: false, reason: "unavailable" }),
    revealResourceFile: async () => ({ ok: false, reason: "unavailable" }),
    openResourceFile: async () => ({ ok: false, reason: "unavailable" }),
    useResource: async (_source, resource) => {
      usedIds.push(resource.id);
      return useResult;
    }
  };
}

function createSearchBridge(overrides: Partial<GlobalSearchHostBridge> = {}): GlobalSearchHostBridge {
  return {
    readCurrentAeEffects: async () => ({
      status: "connected",
      effects: [{ id: "effect:blur", name: "Gaussian Blur", matchName: "ADBE Gaussian Blur 2", aliases: ["高斯模糊"] }],
      isDevelopmentFixture: false
    }),
    executeGlobalSearchAction: async () => ({ ok: true }),
    ...overrides
  };
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let context: GlobalSearchContextValue | null = null;

function Probe() {
  context = useGlobalSearch();
  return null;
}

async function renderProviders(
  searchBridge: GlobalSearchHostBridge,
  storage: MemoryStorage,
  actionService?: ActionService,
  resourceBridge?: ResourceHostBridge
) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      <LanguageProvider>
        <ResourceProvider bridge={resourceBridge ?? createResourceBridge()} storage={storage}>
          <ActionServiceProvider service={actionService}>
            <GlobalSearchProvider bridge={searchBridge}>
              <Probe />
            </GlobalSearchProvider>
          </ActionServiceProvider>
        </ResourceProvider>
      </LanguageProvider>
    );
  });
  if (!context) throw new Error("Global search context was not rendered");
  return context;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  context = null;
});

describe("GlobalSearchProvider", () => {
  it("merges built-in tools, cached resources and current-AE effects", async () => {
    const storage = new MemoryStorage();
    writeStoredResourceSettings(resourceSettings, storage);
    const value = await renderProviders(createSearchBridge(), storage);
    expect(value.search("Quick Tool").some((item) => item.kind === "script")).toBe(true);
    expect(value.search("Gaussian Blur").some((item) => item.kind === "effect")).toBe(true);
    expect(value.search("文字").some((item) => item.kind === "tool")).toBe(true);
  });

  it("refreshes effects explicitly and keeps built-in tools when host is unavailable", async () => {
    const storage = new MemoryStorage();
    const calls: string[] = [];
    const value = await renderProviders(createSearchBridge({
      readCurrentAeEffects: async () => {
        calls.push("effects");
        return { status: "unavailable", effects: [], isDevelopmentFixture: false };
      }
    }), storage);
    expect(value.search("文字").length).toBeGreaterThan(0);
    expect(calls).toEqual(["effects"]);
    await act(async () => { await value.refreshEffects(); });
    expect(calls).toEqual(["effects", "effects"]);
  });

  it("reports an error when refreshing AE effects rejects", async () => {
    const storage = new MemoryStorage();
    let reads = 0;
    const value = await renderProviders(createSearchBridge({
      readCurrentAeEffects: async () => {
        reads += 1;
        if (reads > 1) throw new Error("CEP bridge rejected");
        return { status: "connected", effects: [], isDevelopmentFixture: false };
      }
    }), storage);

    expect(value.effectsStatus).toBe("connected");
    await act(async () => { await value.refreshEffects(); });
    expect(context?.effectsStatus).toBe("error");
  });

  it("finds localized action names while the interface language stays Chinese", async () => {
    const storage = new MemoryStorage();
    const value = await renderProviders(createSearchBridge(), storage);

    expect(value.search("Create Text Layer").some((item) =>
      item.actionId === "layer.createText"
    )).toBe(true);
    expect(value.search("テキストレイヤーを作成").some((item) =>
      item.actionId === "layer.createText"
    )).toBe(true);
    expect(value.search("텍스트 레이어 만들기").some((item) =>
      item.actionId === "layer.createText"
    )).toBe(true);
  });

  it("does not expose planned home placeholders as executable tool results", async () => {
    const storage = new MemoryStorage();
    const value = await renderProviders(createSearchBridge(), storage);

    expect(value.search("项目整理")).toEqual([]);
    expect(value.search("调节").some((item) =>
      item.kind === "tool" && item.toolId === "adjust" && item.opensBanner
    )).toBe(true);
  });

  it("promotes a successfully executed result into recent search order", async () => {
    const storage = new MemoryStorage();
    const value = await renderProviders(createSearchBridge(), storage, {
      run: async () => ({ success: true, message: "ok" })
    });
    const item = value.search("新建文字层").find((candidate) =>
      candidate.actionId === "layer.createText"
    );
    expect(item).toBeDefined();

    await act(async () => {
      await value.executeItem(item!);
    });

    expect(readSearchHistory()[0]).toBe(item?.id);
    expect(context?.index.items.find((candidate) => candidate.id === item?.id)?.recentRank).toBe(0);
    expect(context?.search("")[0]?.id).toBe(item?.id);
  });

  it("delegates indexed script execution through the shared resource command", async () => {
    const storage = new MemoryStorage();
    writeStoredResourceSettings(resourceSettings, storage);
    const actions: unknown[] = [];
    const usedIds: string[] = [];
    const value = await renderProviders(createSearchBridge({
      executeGlobalSearchAction: async (action) => {
        actions.push(action);
        return { ok: true };
      }
    }), storage, undefined, createResourceBridge(usedIds));
    const item = value.search("Quick Tool")[0];
    await act(async () => { await value.executeItem(item); });
    expect(usedIds).toEqual(["custom:tools:quick.jsx"]);
    expect(actions).toEqual([]);
  });

  it("executes every indexed resource type through the shared resource command", async () => {
    const storage = new MemoryStorage();
    const resourceTypes = ["script", "panel", "startup", "preset", "expression"] as const;
    const resources = resourceTypes.map((resourceType) => ({
      ...resourceSettings.index.resources[0],
      id: `custom:tools:${resourceType}`,
      name: `${resourceType} resource`,
      resourceType,
      relativePath: `${resourceType}.jsx`
    }));
    writeStoredResourceSettings({
      ...resourceSettings,
      index: { resources, sourceStates: [] }
    }, storage);
    const usedIds: string[] = [];
    const bridgeActions: unknown[] = [];
    const value = await renderProviders(
      createSearchBridge({
        executeGlobalSearchAction: async (action) => {
          bridgeActions.push(action);
          return { ok: true };
        }
      }),
      storage,
      undefined,
      createResourceBridge(usedIds)
    );

    for (const resource of resources) {
      const item = value.search(resource.name).find((candidate) => candidate.resourceId === resource.id);
      expect(item).toBeDefined();
      await act(async () => { await value.executeItem(item!); });
    }

    expect(usedIds).toEqual(resources.map((resource) => resource.id));
    expect(bridgeActions).toEqual([]);
  });

  it("passes structured resource command failures through global search", async () => {
    const storage = new MemoryStorage();
    writeStoredResourceSettings(resourceSettings, storage);
    const value = await renderProviders(
      createSearchBridge(),
      storage,
      undefined,
      createResourceBridge([], { ok: false, reason: "no-selected-layer" })
    );
    const item = value.search("Quick Tool").find((candidate) => candidate.resourceId);
    expect(item).toBeDefined();
    await expect(value.executeItem(item!)).resolves.toEqual({
      ok: false,
      reason: "no-selected-layer"
    });
  });

  it("discovers anchor actions and executes them through the shared action service", async () => {
    const storage = new MemoryStorage();
    const actionIds: string[] = [];
    const bridgeActions: unknown[] = [];
    const value = await renderProviders(createSearchBridge({
      executeGlobalSearchAction: async (action) => {
        bridgeActions.push(action);
        return { ok: true };
      }
    }), storage, {
      run: async (actionId) => {
        actionIds.push(actionId);
        return { success: true, message: "ok" };
      }
    });

    const item = value.search("锚点 左上").find((candidate) =>
      candidate.actionId === "layer.anchor.top-left"
    );
    expect(item).toBeDefined();
    await act(async () => { await value.executeItem(item!); });
    expect(actionIds).toEqual(["layer.anchor.top-left"]);
    expect(bridgeActions).toEqual([]);
  });

  it("routes marker modifiers and sorting aliases through the existing actions", async () => {
    const runs: unknown[]=[];
    const value=await renderProviders(createSearchBridge(),new MemoryStorage(),{
      run:async(actionId,options)=>{runs.push({actionId,options});return {success:true,message:"ok"};}
    });
    for(const name of ["按标签排序","按类型排序","随机排列","按编号排序","按时长排序","按源名称排序"]) {
      expect(value.search(name).some(item=>item.actionId==="layer.tools.sortLayers")).toBe(true);
    }
    const connector=value.search("放射连线").find(i=>i.actionId==="layer.tools.connectLayers")!;
    expect(connector).toBeTruthy();
    await act(async()=>{await value.executeItem(connector,false,undefined,true);});
    expect(runs.pop()).toMatchObject({actionId:"layer.tools.connectLayers",options:{layerTool:{connection:"settings"}}});
    const mirror=value.search("联动镜像").find(item=>item.actionId==="layer.tools.mirrorLayers")!;
    expect(mirror).toBeTruthy();
    await act(async()=>{await value.executeItem(mirror,false,undefined,true);});
    expect(runs.pop()).toMatchObject({actionId:"layer.tools.mirrorLayers",options:{layerTool:{mirror:"settings"}}});
    const clone=value.search("帧克隆").find(i=>i.actionId==="animation.cloneKeys")!;
    expect(clone).toBeTruthy();
    await act(async()=>{await value.executeItem(clone,false,"batch");});
    expect(runs.pop()).toMatchObject({actionId:"animation.cloneKeys",options:{layerTool:{keys:"reverseClone"}}});
    for (const [title,id] of [["对齐落点","alignEndKeys"],["按各层入点粘贴","pasteInKeys"],["帧等距","spaceKeys"],["时间缩放","scaleKeys"],["帧反向","reverseKeys"],["帧复制","copyKeys"],["帧曲线","curveKeys"],["反向粘贴","pasteReversedKeys"]]) {
      expect(value.search(title).some(i=>i.actionId==="animation."+id)).toBe(true);
    }
    const item=value.search("图层标记").find(i=>i.actionId==="layer.tools.addMarker")!;
    await act(async()=>{await value.executeItem(item,false,"batch");});
    expect(runs).toEqual([{actionId:"layer.tools.addMarker",options:{layerTool:{marker:"batch"}}}]);
  });

  it("passes Ctrl to the same solo command from search", async () => {
    const runs: unknown[] = [];
    const value = await renderProviders(createSearchBridge(), new MemoryStorage(), {
      run: async (actionId, options) => {
        runs.push({actionId,options});
        return { success:true, message:"ok" };
      }
    });
    const item = value.index.items.find(i => i.actionId === "layer.tools.soloLayers")!;
    await act(async () => { await value.executeItem(item,true); });
    expect(runs).toEqual([{actionId:"layer.tools.soloLayers", options:{layerModifier:"ctrl"}}]);
  });

  it("discovers alignment actions and executes them in smart mode", async () => {
    const storage = new MemoryStorage();
    const runs: Array<{ actionId: string; options: unknown }> = [];
    const value = await renderProviders(createSearchBridge(), storage, {
      run: async (actionId, options) => {
        runs.push({ actionId, options });
        return { success: true, message: "ok" };
      }
    });

    const item = value.index.items.find((candidate) =>
      candidate.actionId === "layer.align.left"
    );
    expect(item).toBeDefined();
    await act(async () => { await value.executeItem(item!); });
    expect(runs).toEqual([
      { actionId: "layer.align.left", options: undefined }
    ]);
  });

  it("discovers all nine layer actions by localized title and reuses the action service", async () => {
    const storage = new MemoryStorage();
    const runs: Array<{ actionId: string; options: unknown }> = [];
    const value = await renderProviders(createSearchBridge(), storage, {
      run: async (actionId, options) => {
        runs.push({ actionId, options });
        return { success: true, message: "ok" };
      }
    });
    const expected = [
      ["新建文字层", "layer.createText"],
      ["新建纯色层", "layer.createSolid"],
      ["新建形状层", "layer.createShape"],
      ["新建调整层", "layer.createAdjustment"],
      ["新建空对象", "layer.createNull"],
      ["新建摄像机", "layer.createCameraRig"],
      ["新建灯光", "layer.createLight"],
      ["预合成", "layer.precomposeSelected"],
      ["解预合成", "layer.unprecomposeSelected"]
    ] as const;

    for (const [query, actionId] of expected) {
      expect(value.search(query).some((item) => item.actionId === actionId)).toBe(true);
    }

    for (const actionId of ["layer.precomposeSelected", "layer.unprecomposeSelected"]) {
      const item = value.index.items.find((candidate) => candidate.actionId === actionId);
      expect(item).toBeDefined();
      await act(async () => { await value.executeItem(item!); });
    }
    expect(runs).toEqual([
      { actionId: "layer.precomposeSelected", options: { languageId: "zh-CN" } },
      { actionId: "layer.unprecomposeSelected", options: { languageId: "zh-CN" } }
    ]);
  });
});
