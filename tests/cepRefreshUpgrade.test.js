import { createContext, runInContext } from "node:vm";
import { expect, it, vi } from "vitest";
import hostSource from "../public/host/index.jsx?raw";
import { reloadCepPanel } from "../src/dev/cepDevTools";

function fixture() {
  const path = "C:/扩展/NYA Works";
  const engine = createContext({JSON, File: function (file) {
    this.exists = file === path + "/host/index.jsx";
  }});
  const load = () => runInContext(hostSource, engine);
  engine.$ = {global:engine, evalFile:load};
  load();
  const reload = vi.fn();
  const refresh = () => reloadCepPanel({reload}, {__adobe_cep__:{
    getSystemPath: () => encodeURI("file:///" + path),
    evalScript: (script,callback) => callback(runInContext(script,engine))
  }});
  return {engine,refresh,reload,load};
}

it("lets an already open alpha.2 panel pass its legacy check before updating", () => {
  const {engine} = fixture();
  expect(runInContext(`
    $.evalFile(new File("C:/扩展/NYA Works/host/index.jsx"));
    typeof NYAWORKS.runLayerLocks === "function" &&
    typeof NYAWORKS.runLayerSelection === "function" &&
    NYAWORKS.getHostRevision() === "precompose-hierarchy-host-20261019-1"
  `,engine)).toBe(true);
  expect(engine.NYAWORKS.runLayerRename).toBeTypeOf("function");
});

it("accepts both a changed revision and a second refresh of the same build", async () => {
  const {engine,refresh,reload,load} = fixture();
  engine.$.evalFile = () => {
    load();
    engine.NYAWORKS.getHostRevision = () => "future-build";
  };
  expect(await refresh()).toBe(true);
  expect(await refresh()).toBe(true);
  expect(reload).toHaveBeenCalledTimes(2);
});

it("rejects a silent evalFile failure even if the old Host already has every method", async () => {
  const {engine,refresh,reload} = fixture();
  engine.$.evalFile = () => {};
  expect(await refresh()).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it("rejects an incomplete new API", async () => {
  const {engine,refresh,reload,load} = fixture();
  engine.$.evalFile = () => {
    load();
    delete engine.NYAWORKS.runLayerRename;
  };
  expect(await refresh()).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});
