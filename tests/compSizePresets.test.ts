// @vitest-environment jsdom
import {afterEach,expect,it} from "vitest";
import {catalog,readPresets,storageKey,type Preset} from "../src/compSize/presets";
import {keyOf,validSize} from "../src/compSize/model";

afterEach(()=>localStorage.clear());
const prefs={custom:[],pinned:[]};
it("offers six common cards first, then three resolution families and two platform categories",()=>{
  const {pages,all}=catalog(prefs,"zhCN");
  expect(pages.map(p=>p.title)).toEqual(["常用","1080P","2K","4K","国内平台","海外平台","自定义"]);
  expect(pages[0].items.map(keyOf)).toEqual(["1920x1080","1080x1920","1080x1080","1080x1350","1080x1440","3840x2160"]);
  expect(pages.slice(1,4).map(p=>p.items.slice(0,3).map(keyOf))).toEqual([
    ["1920x1080","1080x1920","1080x1080"],["2560x1440","1440x2560","1440x1440"],["3840x2160","2160x3840","2160x2160"]
  ]);
  expect(all.every(validSize)).toBe(true);
  expect(new Set(all.map(p=>p.id)).size).toBe(all.length);
  expect(pages[4].items.map(p=>p.label)).toContain("小红书");
  expect(pages[5].items.map(p=>p.label)).toContain("YouTube");
});
it("keeps v1 custom presets and pins even when their dimensions match a new built-in",()=>{
  const old={custom:[{width:1440,height:2560,label:"Portrait QHD"}],pinned:["1440x2560","3840x2160"]};
  localStorage.setItem("nyaworks.compSize.v1",JSON.stringify(old));
  const migrated=readPresets();
  const first=catalog(migrated,"en").pages[0];
  expect(first.items[0].label).toBe("Portrait QHD");
  expect(keyOf(first.items[1])).toBe("3840x2160");
  localStorage.setItem(storageKey,JSON.stringify(migrated));
  expect(readPresets()).toEqual(migrated);
  expect(localStorage.getItem("nyaworks.compSize.v1")).toBe(JSON.stringify(old));
});
it("paginates custom categories and pinned overflow without dropping any entries",()=>{
  const custom:Preset[]=Array.from({length:14},(_,n)=>({id:"user-"+n,label:"Shot"+n,group:"@Brand",user:true,width:100+n,height:100}));
  const pinned=custom.map(p=>p.id).reverse();
  localStorage.setItem(storageKey,JSON.stringify({custom,pinned}));
  const {pages}=catalog(readPresets(),"zhCN");
  expect(pages.every(page=>page.items.length<=6)).toBe(true);
  expect(pages.filter(p=>p.group==="@Brand").flatMap(p=>p.items)).toEqual(custom);
  expect(pages.slice(0,3).flatMap(p=>p.items.map(item=>item.id))).toEqual(pinned);
});
it("ignores broken data and unsafe dimensions",()=>{
  localStorage.setItem(storageKey,"{");
  expect(readPresets()).toEqual(prefs);
  localStorage.setItem(storageKey,JSON.stringify({custom:[null,{}, {id:"user-x",width:0,height:40,label:"bad"}]}));
  expect(readPresets()).toEqual(prefs);
});
