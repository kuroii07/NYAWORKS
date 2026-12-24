import { describe, expect, it, vi } from "vitest";
import { createCepHostExecutor } from "../src/actions/executors";
import { coreActionRegistry } from "../src/actions/registry";
import { assignSlot, defaultGrid, defaultShortcuts, selectionId, selectionKinds } from "../src/actions/definitions/selectionActions";
import { normalizeHomeSettings } from "../src/settings/homeSettingsStorage";
import { selectionGroups } from "../src/i18n/selection";

const snapshot={hostAvailable:true,activeComp:true,selectedLayers:1,selectedKeys:0};
describe("shared layer selection actions",()=>{
  it("registers all panel entries exactly once with five labels",()=>{
    expect(Object.values(selectionGroups).flat().sort()).toEqual([...selectionKinds].sort());
    for(const kind of selectionKinds){
      const definition=coreActionRegistry.get(selectionId(kind))!;
      expect(definition.execute).toEqual({type:"host",command:selectionGroups.locks.some(k=>k===kind)?"runLayerLocks":"runLayerSelection",payload:{kind}});
      expect(Object.values(definition.title)).toHaveLength(5);
      expect(Object.values(definition.title).every(Boolean)).toBe(true);
    }
  });
  it("preserves the mode and validates host calls",async()=>{
    const evalScript=vi.fn((_script:string,cb:(s:string)=>void)=>cb('{"ok":true,"count":4}'));
    const exec=createCepHostExecutor({__adobe_cep__:{evalScript}});
    const def=coreActionRegistry.get(selectionId("family"))!;
    expect(await exec(def,snapshot,{selectionMode:"add"})).toMatchObject({success:true,data:{count:4}});
    expect(evalScript.mock.calls[0][0]).toBe('NYAWORKS.runLayerSelection("family","add")');
    await exec({...def,execute:{...def.execute,payload:{kind:"bogus"}}},snapshot);
    await exec(coreActionRegistry.get(selectionId("invert"))!,snapshot,{selectionMode:"filter"});
    expect(evalScript).toHaveBeenCalledTimes(1);
  });
  it("loads locked layers and only sends validated numeric IDs to the host",async()=>{
    const list={ok:true,compId:9,compName:"Main",layers:[{id:21,index:3,name:'the "same"'}]};
    const evalScript=vi.fn((script:string,cb:(s:string)=>void)=>cb(JSON.stringify(script.includes(",")?{ok:true,count:1}:list)));
    const exec=createCepHostExecutor({__adobe_cep__:{evalScript}});
    const def=coreActionRegistry.get(selectionId("locked"))!;
    expect(await exec(def,snapshot)).toMatchObject({success:true,data:{...list,all:false}});
    const unlock={compId:9,ids:[21],select:true};
    expect(await exec(def,snapshot,{unlock})).toMatchObject({success:true,data:{count:1,lock:"selected"}});
    expect(evalScript.mock.calls[1][0]).toBe('NYAWORKS.runLayerLocks("locked",9,"21",true)');
    for(const ids of [[],[21,21],[-1],[0],[2.5],[NaN]]) {
      expect((await exec(def,snapshot,{unlock:{...unlock,ids}})).success).toBe(false);
    }
    expect(evalScript).toHaveBeenCalledTimes(2);
  });
  it("swaps duplicate slots, persists pins separately, and rejects broken layouts",()=>{
    const selectionGrid=assignSlot(defaultGrid,0,"camera");
    expect(selectionGrid[5]).toBe("text");
    const pins=assignSlot(defaultShortcuts,2,"image");
    const raw={selectionGrid,selectionShortcuts:pins,selectionBanner:true};
    expect(normalizeHomeSettings(JSON.parse(JSON.stringify(raw)))).toMatchObject(raw);
    expect(normalizeHomeSettings({...raw,selectionGrid:["broken"]}).selectionGrid).toEqual(defaultGrid);
    expect(normalizeHomeSettings({...raw,selectionGrid:assignSlot(defaultGrid,0,"all")}).selectionGrid).toEqual(defaultGrid);
  });
});
