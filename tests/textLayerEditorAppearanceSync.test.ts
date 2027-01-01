import { createTextEditorAppearanceBridge, type TextEditorAppearance } from "../src/host/textEditorAppearanceBridge";
import type { CepApplicationEvent } from "../src/host/cepBridge";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  startTextEditorAppearancePublisher,
  startTextEditorAppearanceSubscriber
} from "../src/textLayerEditor/appearanceSync";

describe("text layer editor appearance sync", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes the main panel theme and language through the shared host bridge", async () => {
    let storedAppearance: unknown = null;
    const bridge = {
      async writeAppearance(appearance: unknown) {
        storedAppearance = appearance;
        return true;
      },
      async readAppearance() {
        return null;
      }
    };

    startTextEditorAppearancePublisher(
      { themeId: "deep-emerald", languageId: "en" },
      bridge
    );
    await Promise.resolve();

    expect(storedAppearance).toEqual({
      themeId: "deep-emerald",
      languageId: "en"
    });
  });

  it("retries briefly while the refreshed CEP host script is becoming available", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    let storedAppearance: unknown = null;
    const bridge = {
      async writeAppearance(appearance: unknown) {
        attempts += 1;
        if (attempts < 2) return false;
        storedAppearance = appearance;
        return true;
      },
      async readAppearance() {
        return null;
      }
    };

    const stop = startTextEditorAppearancePublisher(
      { themeId: "deep-emerald", languageId: "en" },
      bridge
    );
    await vi.advanceTimersByTimeAsync(300);

    expect(storedAppearance).toEqual({
      themeId: "deep-emerald",
      languageId: "en"
    });
    stop();
  });

  it("applies validated CEP events immediately and ignores a late initial read", async () => {
    const sent = { themeId: "molten-amber", languageId: "zh-CN", appearance: "light", brightness: 93 } as const;
    const callbacks = new Set<(event: CepApplicationEvent) => void>();
    const bridge = createTextEditorAppearanceBridge({ __adobe_cep__: {
      evalScript: (_, callback) => callback(JSON.stringify({
        ok: true, appearance: { ...sent, appearance: "dark" }
      })),
      addEventListener: (_, fn) => { callbacks.add(fn); },
      removeEventListener: (_, fn) => { callbacks.delete(fn); },
      dispatchEvent: event => callbacks.forEach(fn => fn(event))
    }});
    const received: TextEditorAppearance[] = [];
    const stop = startTextEditorAppearanceSubscriber(value => received.push(value), bridge);
    bridge.broadcast?.(sent);
    bridge.broadcast?.({ ...sent, brightness: 4 });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(received).toEqual([sent]);
    stop();
    expect(callbacks.size).toBe(0);
  });

  it("reads the shared host appearance once without keeping a Host poll alive", async () => {
    vi.useFakeTimers();
    let readIndex = 0;
    const bridge = {
      async writeAppearance() {
        return true;
      },
      async readAppearance() {
        readIndex += 1;
        return { themeId: "deep-emerald" as const, languageId: "en" as const };
      }
    };
    const applied: unknown[] = [];

    const stop = startTextEditorAppearanceSubscriber(
      (appearance) => applied.push(appearance),
      bridge
    );
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(800);

    expect(applied).toEqual([
      { themeId: "deep-emerald", languageId: "en" }
    ]);
    expect(readIndex).toBe(1);

    stop();
    await vi.advanceTimersByTimeAsync(800);
    expect(readIndex).toBe(1);
  });
});
