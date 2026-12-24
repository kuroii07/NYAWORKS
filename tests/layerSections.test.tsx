// @vitest-environment jsdom
import {act} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,expect,it,vi} from "vitest";
import {LanguageProvider} from "../src/i18n/LanguageProvider";
import {SettingsProvider} from "../src/settings/SettingsProvider";
import {ActionServiceProvider} from "../src/actions/ActionServiceProvider";
import type {ActionService} from "../src/actions/service";
import {LayersPage} from "../src/pages/LayersPage";
import {HomePage} from "../src/pages/HomePage";
import {isKnownHomeToolId} from "../src/homeLayouts/catalog";
import {toggleHomeFavorite} from "../src/homeLayouts/layoutOperations";
import {getActiveHomeLayout,normalizeHomeSettings} from "../src/settings/homeSettingsStorage";
import {DEFAULT_HOME_SETTINGS} from "../src/settings/types";
import {LANGUAGE_IDS} from "../src/i18n/languages";
import {UI_COPY} from "../src/i18n/translations";

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
let root:Root | undefined;
const render=async(home=false)=>{
  if(root) act(()=>root?.unmount());
  root=createRoot(document.body.appendChild(document.createElement("div")));
  const run=vi.fn<ActionService["run"]>(async (id:string)=>({success:true,message:"ok",data:id==="layer.rename.batch"
    ? {compName:"Main",rows:[]} : {count:1}}));
  await act(async()=>root?.render(<LanguageProvider><SettingsProvider><ActionServiceProvider service={{run}}>
    {home?<HomePage/>:<LayersPage/>}
  </ActionServiceProvider></SettingsProvider></LanguageProvider>));
  return run;
};
const ui=(selector:string)=>document.querySelector<HTMLElement>(selector)!;
const pin=async(id:string)=>{
  await act(async()=>{ui('[data-home-tool="'+id+'"]').dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));});
  await act(async()=>ui('[role=menuitem]').click());
};
afterEach(()=>{
  act(()=>root?.unmount()); root=undefined;
  document.body.replaceChildren(); window.localStorage.clear(); vi.restoreAllMocks();
});

it("keeps all commands in a section in one grid, including the final partial row",async()=>{
  await render();
  for(const section of ["manage","display","order","time","transform","arrangement","properties"]){
    const group=ui('[data-layer-section="'+section+'"]');
    const grids=group.querySelectorAll(".layer-tiles");
    expect(grids).toHaveLength(1);
    for(const button of group.querySelectorAll("[data-home-tool]")){
      expect(button.parentElement).toBe(grids[0]);
      expect(button.classList.contains("layer-tile")).toBe(true);
    }
  }
  expect(ui("[data-home-tool=mirrorLayers]").closest(".layer-group")).toBe(ui("[data-layer-section=transform]"));
  expect(Array.from(document.querySelectorAll<HTMLElement>("[data-layer-section=arrangement] .layer-tile"),b=>b.dataset.homeTool))
    .toEqual(["distributeLayers","gridLayers","radialLayers"]);
});

it("pins every type of layer action to the active layout and runs shortcuts after remount",async()=>{
  const calls=await render();
  const ids=Array.from(document.querySelectorAll<HTMLElement>(".layer-group [data-home-tool]"),el=>el.dataset.homeTool);
  expect(new Set(ids).size).toBe(73);
  for(const id of ids) {
    if (!isKnownHomeToolId(id)) throw Error("Missing "+id);
    for(const lang of LANGUAGE_IDS) expect(UI_COPY[lang].home.toolLabels[id]).toBeTruthy();
  }
  for(const id of ["flipX","textLayer","anchor.center","align.center-x","invertSelection","advancedSelection","layerRename","offset","flipY"]) await pin(id);
  expect(calls.mock.calls.map(x=>x[0])).toEqual(["layer.rename.batch"]);
  const service=await render(true);
  const groups=document.querySelectorAll(".tool-group");
  expect(groups).toHaveLength(7);
  expect(groups[0].querySelector("h3")?.textContent).toBe("我的常用");
  expect(groups[1].querySelectorAll(".tool-button")).toHaveLength(1);
  const shortcuts=groups[0].querySelectorAll<HTMLButtonElement>(".tool-button");
  for (const i of [0,1,2,3,4,6,7]) await act(async()=>shortcuts[i].click());
  expect(service.mock.calls.map(x=>x[0])).toEqual(["layer.tools.flipX","layer.createText","layer.anchor.center",
    "layer.align.center-x","layer.select.invert","layer.rename.batch","layer.tools.offset"]);
});

it("inserts timing after order without resetting an existing layout or duplicating offset",async()=>{
  window.localStorage.setItem("nyaworks.layers.sections.v1",JSON.stringify({
    order:["create","order","display","manage","transform","spatial"],collapsed:["display"]
  }));
  await render();
  expect(Array.from(document.querySelectorAll<HTMLElement>(".layer-group"),el=>el.dataset.layerSection))
    .toEqual(["create","order","time","display","manage","transform","arrangement","properties","spatial"]);
  expect(ui("[data-layer-section=display]").hasAttribute("open")).toBe(false);
  expect(document.querySelectorAll("[data-home-tool=offset]")).toHaveLength(1);
  const ids=["trimIn","trimOut","matchWorkArea","setDuration","splitLayer","offset","extendToStart","extendToEnd","extendBoth"];
  expect(Array.from(document.querySelectorAll<HTMLElement>("[data-layer-section=time] [data-home-tool]"),el=>el.dataset.homeTool)).toEqual(ids);
  for(const id of ids) await pin(id);
  const run=await render(true);
  const favorites=Array.from(document.querySelectorAll(".tool-group")).slice(0,2);
  expect(favorites.map(group=>group.querySelectorAll(".tool-button").length)).toEqual([8,1]);
  for(const button of favorites.flatMap(group=>Array.from(group.querySelectorAll<HTMLButtonElement>(".tool-button")))){
    await act(async()=>button.click());
  }
  expect(run.mock.calls.map(([id])=>id)).toEqual(ids.map(id=>"layer.tools."+id));
});

it("converts durations, blocks invalid values and sends whole frames on Enter",async()=>{
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"setDuration",token:"13-1",
    compName:"Main",rows:[{index:1,name:"A"}],initialFrames:50,frameDuration:1/25}});
  await act(async()=>ui("[data-home-tool=setDuration]").click());
  const input=ui(".layer-duration input") as HTMLInputElement;
  const apply=ui(".layer-duration .app-dialog__button--primary") as HTMLButtonElement;
  const change=(value:string)=>act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,value);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(input.value).toBe("50");
  expect(document.activeElement).toBe(input);
  change("2.5");
  expect(apply.disabled).toBe(true);
  change("50");
  act(()=>ui(".layer-duration__controls button:last-child").click());
  expect(input.value).toBe("2");
  for(const value of ["0","0.001","-2","1e9",""]) {
    change(value);
    expect(apply.disabled).toBe(true);
  }
  change("1.5");
  expect(apply.disabled).toBe(false);
  expect(ui(".layer-duration__info").textContent).toContain("38 帧");
  await act(async()=>{input.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));});
  expect(run).toHaveBeenCalledWith("layer.tools.setDuration",{layerTool:{token:"13-1",value:38,reverse:false}});
  expect(ui(".layer-duration")).toBeNull();
});

it("connects immediately, opens settings on right click and passes the chosen center and stroke",async()=>{
  const run=await render(),button=ui("[data-home-tool=connectLayers]");
  await act(async()=>button.click());
  expect(run).toHaveBeenCalledWith("layer.tools.connectLayers",{languageId:"zh-CN"});
  act(()=>{button.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));});
  const items=document.querySelectorAll<HTMLButtonElement>("[role=menuitem]");
  expect(Array.from(items,i=>i.textContent)).toEqual(["添加到首页","连线设置"]);
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"connectLayers",token:"15-1",compName:"Test",
    rows:[{index:1,name:"A"},{index:5,name:"B"}]}});
  await act(async()=>items[1].click());
  expect(run).toHaveBeenCalledWith("layer.tools.connectLayers",{languageId:"zh-CN",layerTool:{connection:"settings"}});
  const choices=document.querySelectorAll<HTMLButtonElement>(".layer-connect__choices button");
  expect(choices[2].disabled).toBe(true);
  act(()=>choices[1].click());
  act(()=>ui(".layer-connect__center button:last-child").click());
  act(()=>choices[5].click());
  act(()=>ui(".layer-connect__dash input").click());
  await act(async()=>ui(".layer-connect .app-dialog__button--primary").click());
  expect(run).toHaveBeenCalledWith("layer.tools.connectLayers",{languageId:"zh-CN",layerTool:{
    connection:"create",mode:"radial",center:1,path:"curve",token:"15-1",width:3,color:"#FFFFFF",dash:12,gap:8}});
  await pin("connectLayers");
  const home=await render(true);
  await act(async()=>{ui(".tool-group:first-child .tool-button").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
  expect(home).toHaveBeenCalledWith("layer.tools.connectLayers",{languageId:"zh-CN",layerTool:{connection:"settings"}});
});

it("previews signed mirror shifts, validates, resets and submits axis offsets",async()=>{
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"mirrorLayers",token:"16-1",compName:"Comp",
    rows:[{index:1,name:"Title"}]}});
  await act(async()=>ui("[data-home-tool=mirrorLayers]").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true})));
  const apply=ui(".layer-mirror .app-dialog__button--primary") as HTMLButtonElement;
  const input=ui(".layer-mirror__offset input") as HTMLInputElement;
  const change=(v:string)=>act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,v);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  for(const v of ["","-","1e3","0.005","30001"]) {change(v);expect(apply.disabled).toBe(true);}
  change("+0.29");expect(ui(".layer-mirror__delta strong").textContent).toBe("→ 0.58 px");
  act(()=>ui(".layer-mirror__offset button").click());
  expect(input.value).toBe("0");
  change("-20.25");act(()=>ui(".layer-mirror__group button:nth-child(2)").click());
  expect(ui(".layer-mirror__delta strong").textContent).toBe("↑ 40.5 px");
  await act(async()=>apply.click());
  expect(run).toHaveBeenCalledWith("layer.tools.mirrorLayers",{languageId:"zh-CN",layerTool:{
    mirror:"create",token:"16-1",axis:"y",linked:false,reference:-1,offset:-20.25}});
});

it("opens mirror settings on Shift-click and right-click, then creates linked copies",async()=>{
  const run=await render(),button=ui("[data-home-tool=mirrorLayers]");
  await act(async()=>button.click());
  expect(run).toHaveBeenCalledWith("layer.tools.mirrorLayers",{languageId:"zh-CN"});
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"mirrorLayers",token:"16-1",compName:"Test",
    rows:[{index:1,name:"A"},{index:5,name:"B"}]}});
  await act(async()=>button.dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true})));
  expect(run.mock.calls).toContainEqual(["layer.tools.mirrorLayers",{languageId:"zh-CN",layerTool:{mirror:"settings"}}]);
  const choices=document.querySelectorAll<HTMLButtonElement>(".layer-mirror__group button");
  await act(async()=>choices[1].click());
  await act(async()=>choices[3].click());
  const reference=document.querySelectorAll<HTMLButtonElement>(".layer-mirror__reference button");
  await act(async()=>reference[1].click());
  await act(async()=>ui(".layer-mirror .app-dialog__button--primary").click());
  expect(run.mock.calls).toContainEqual(["layer.tools.mirrorLayers",{languageId:"zh-CN",layerTool:{
    mirror:"create",token:"16-1",axis:"y",linked:true,reference:0}}]);
  act(()=>{button.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));});
  const menu=Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menuitem]"),e=>e.textContent);
  expect(menu).toEqual(["添加到首页","镜像设置"]);
  await act(async()=>document.querySelector<HTMLButtonElement>('[role=menuitem]:last-child')?.click());
  expect(run.mock.calls).toContainEqual(["layer.tools.mirrorLayers",{languageId:"zh-CN",layerTool:{mirror:"settings"}}]);
});

it("keeps quick add and exposes marker shortcuts from layers, the context menu and Home",async()=>{
  const run=await render();
  const marker=ui("[data-home-tool=addMarker]");
  await act(async()=>marker.click());
  expect(run).toHaveBeenCalledWith("layer.tools.addMarker",undefined);
  for(const [key,mode] of [["altKey","batch"],["shiftKey","edit"],["ctrlKey","remove"]]){
    await act(async()=>{marker.dispatchEvent(new MouseEvent("click",{bubbles:true,[key]:true}));});
    expect(run).toHaveBeenLastCalledWith("layer.tools.addMarker",{layerTool:{marker:mode}});
  }
  act(()=>{marker.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));});
  const items=Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menuitem]"));
  expect(items.map(i=>i.textContent)).toEqual(["添加到首页","编辑标记","批量标记","删除当前标记"]);
  await act(async()=>items[2].click());
  expect(run).toHaveBeenLastCalledWith("layer.tools.addMarker",{layerTool:{marker:"batch"}});
  await pin("addMarker");
  const home=await render(true);
  await act(async()=>{ui(".tool-group:first-child .tool-button").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
  expect(home).toHaveBeenCalledWith("layer.tools.addMarker",{layerTool:{marker:"edit"}});
});

it("blocks invalid batches and disables copying without a marker source",async()=>{
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"addMarker",mode:"batch",token:"15-1",
    compName:"Main",rows:[{index:1,name:"A"},{index:2,name:"B"}],sourceCount:0,common:{label:0,frames:0,comment:""}}});
  await act(async()=>{ui("[data-home-tool=addMarker]").dispatchEvent(new MouseEvent("click",{bubbles:true,altKey:true}));});
  const apply=ui(".layer-markers .app-dialog__button--primary") as HTMLButtonElement;
  const spacing=ui(".layer-markers__fields input");
  expect(apply.disabled).toBe(false);
  act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(spacing,"0");
    spacing.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(apply.disabled).toBe(true);
  act(()=>ui(".layer-markers__modes button:last-child").click());
  expect(ui(".layer-markers [role=alert]").textContent).toContain("没有可复制的标记");
  expect(apply.disabled).toBe(true);
  act(()=>ui(".layer-markers__modes button:nth-child(3)").click());
  expect(apply.disabled).toBe(false);
  await act(async()=>apply.click());
  expect(run).toHaveBeenCalledWith("layer.tools.addMarker",{layerTool:{marker:"apply",token:"15-1",mode:"out",step:1,count:1,label:0,frames:0,comment:""}});
});

async function openBatchMarkers() {
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"addMarker",mode:"batch",token:"15-1",
    compName:"Main",rows:[{index:1,name:"A"},{index:2,name:"B"}],sourceCount:2,common:{label:0,frames:0,comment:""}}});
  await act(async()=>{ui("[data-home-tool=addMarker]").dispatchEvent(new MouseEvent("click",{bubbles:true,altKey:true}));});
  return run;
}

it("previews numbered marker names and validates the start",async()=>{
  const run=await openBatchMarkers();
  const start=ui(".layer-markers__number input") as HTMLInputElement;
  const apply=ui(".layer-markers .app-dialog__button--primary") as HTMLButtonElement;
  expect(start.disabled).toBe(true);
  act(()=>ui(".layer-markers__number button").click());
  const change=(value:string)=>act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(start,value);
    start.dispatchEvent(new Event("input",{bubbles:true}));
  });
  change("1.5");expect(apply.disabled).toBe(true);
  change("099");expect(ui(".layer-markers__sample").textContent).toBe("099→101");
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("layer.tools.addMarker",{layerTool:expect.objectContaining({numberStart:"099",mode:"interval"})});
});

it("defaults to comp time and sends only relative copy when selected",async()=>{
  const run=await openBatchMarkers();
  act(()=>ui(".layer-markers__number button").click());
  act(()=>ui(".layer-markers__modes button:last-child").click());
  expect(ui(".layer-markers__alignment button").getAttribute("aria-pressed")).toBe("true");
  act(()=>ui(".layer-markers__alignment button:last-child").click());
  await act(async()=>ui(".layer-markers .app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("layer.tools.addMarker",{layerTool:{marker:"apply",token:"15-1",mode:"copyIn",step:1,count:1,label:0,frames:0,comment:""}});
});

it("keeps mixed fields untouched when editing only the marker color",async()=>{
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"addMarker",mode:"edit",token:"14-1",
    compName:"Main",rows:[{index:1,name:"A"},{index:2,name:"B"}],sourceCount:2,common:{label:null,frames:null,comment:null}}});
  await act(async()=>{ui("[data-home-tool=addMarker]").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
  act(()=>ui(".layer-markers__palette button").click());
  await act(async()=>ui(".layer-markers .app-dialog__button--primary").click());
  expect(run).toHaveBeenCalledWith("layer.tools.addMarker",{layerTool:{marker:"apply",token:"14-1",mode:"edit",step:1,count:1,label:1,frames:-1,comment:null}});
});

it("previews selected slots, switches direction and applies the displayed shuffle",async()=>{
  const run=await render();
  const orders=Array.from({length:9},(_,i)=>i===5?[[1,0]]:[[0,1],[1,0]]);
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"sortLayers",token:"14-2",compName:"Main",orders,rows:[{index:1,name:"A"},{index:4,name:"B"}]}});
  await act(async()=>ui("[data-home-tool=sortLayers]").click());
  expect(document.querySelectorAll(".layer-options__sort button")).toHaveLength(9);
  act(()=>ui(".layer-options__sort button:nth-child(7)").click());
  expect(ui(".layer-sort__preview .layer-options__rows span").textContent).toBe("A");
  act(()=>ui(".layer-options__choices button:last-child").click());
  expect(ui(".layer-sort__preview .layer-options__rows .is-moved").textContent).toBe("B#4 → #1");
  act(()=>ui(".layer-options__sort button:nth-child(6)").click());
  expect(ui(".layer-options__choices")).toBeNull();
  expect(ui(".layer-sort__preview .layer-options__rows span").textContent).toBe("B");
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenCalledWith("layer.tools.sortLayers",{layerTool:{token:"14-2",value:5,reverse:false}});
});

it("places source access in management and runs all three tools from favorites",async()=>{
  await render();
  for(const id of ["locateLayerSource","openSourceFolder","moveToLayer"]){
    expect(ui('[data-home-tool="'+id+'"]').closest("details")?.dataset.layerSection)
      .toBe(id==="moveToLayer"?"order":"manage");
    await pin(id);
  }
  const run=await render(true);
  for(const button of Array.from(document.querySelectorAll<HTMLButtonElement>(".tool-group:first-child .tool-button"))){
    await act(async()=>button.click());
  }
  expect(run.mock.calls.map(([id])=>id)).toEqual(["layer.tools.locateLayerSource","layer.tools.openSourceFolder","layer.tools.moveToLayer"]);
});

it.each([["secondary",false],["primary",true]] as const)("moves relative to a searched layer via %s",async(button,below)=>{
  const run=await render();
  run.mockResolvedValueOnce({success:true,message:"",data:{
    key:"moveToLayer",token:"12-1",compName:"Main",rows:[{index:1,name:"A"}],
    destinations:[{index:2,name:"背景 #18"},{index:18,name:"背景"}]
  }});
  await act(async()=>ui('[data-home-tool=moveToLayer]').click());
  const action=()=>ui(".layer-move .app-dialog__button--"+button) as HTMLButtonElement;
  expect(action().disabled).toBe(true);
  act(()=>ui(".layer-move .layer-options__rows button").click());
  expect(action().disabled).toBe(false);
  const input=ui(".layer-move input");
  act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"#18");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(action().disabled).toBe(true);
  expect(document.querySelectorAll(".layer-move .layer-options__rows button")).toHaveLength(1);
  act(()=>ui(".layer-move .layer-options__rows button").click());
  await act(async()=>action().click());
  expect(run).toHaveBeenCalledWith("layer.tools.moveToLayer",{layerTool:{token:"12-1",value:18,reverse:below}});
  expect(ui(".layer-move")).toBeNull();
});

it("removes a favorite directly on Home without running it or deleting its original slot",async()=>{
  await render();
  await pin("duplicateLayer");
  const run=await render(true);
  const trigger=ui(".tool-group:first-child .tool-button");
  act(()=>{trigger.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true}));});
  expect(ui('[role=menuitem]').textContent).toBe("从常用移除");
  act(()=>ui('[role=menuitem]').click());
  expect(run).not.toHaveBeenCalled();
  expect(document.querySelectorAll(".tool-group")).toHaveLength(5);
  await render(true);
  expect(document.querySelectorAll('.tool-group button[aria-label="复制图层"]')).toHaveLength(1);
});

it("toggles all groups and persists keyboard ordering including layer management",async()=>{
  await render();
  const header=ui('[data-layer-section=manage] summary');
  act(()=>header.click());
  expect(header.parentElement?.hasAttribute("open")).toBe(false);
  act(()=>{header.dispatchEvent(new KeyboardEvent("keydown",{bubbles:true,key:"ArrowDown",altKey:true}));});
  await render();
  expect(ui(".layer-group").dataset.layerSection).toBe("display");
  expect(ui("[data-layer-section=manage]").hasAttribute("open")).toBe(false);
  act(()=>ui("[data-layer-section=manage] summary").click());
  expect(ui("[data-layer-section=manage]").hasAttribute("open")).toBe(true);
});

it("moves a section by pointer without toggling it and cancels on Escape",async()=>{
  await render();
  const cards=Array.from(document.querySelectorAll<HTMLElement>(".layer-group"));
  cards.forEach((card,i)=>vi.spyOn(card,"getBoundingClientRect").mockReturnValue(new DOMRect(0,i*100,300,100)));
  const pointer=(target:EventTarget,type:string,y:number)=>act(()=>{
    target.dispatchEvent(new MouseEvent(type,{button:0,bubbles:true,clientY:y}));
  });
  const header=ui("[data-layer-section=manage] summary");
  pointer(header,"pointerdown",10);pointer(window,"pointermove",180);
  act(()=>{window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));});
  expect(ui(".layer-group").dataset.layerSection).toBe("manage");
  pointer(header,"pointerdown",10);pointer(window,"pointermove",180);pointer(window,"pointerup",180);
  act(()=>{header.dispatchEvent(new MouseEvent("click",{detail:1,bubbles:true,cancelable:true}));});
  expect(ui(".layer-group").dataset.layerSection).toBe("display");
  expect(header.parentElement?.hasAttribute("open")).toBe(true);
});

it("leaves existing layout groups and other layouts intact when adding and removing favorites",()=>{
  const original=getActiveHomeLayout(DEFAULT_HOME_SETTINGS);
  const custom={...original,id:"other",kind:"custom" as const,name:{kind:"custom" as const,value:"Other"}};
  const settings={...DEFAULT_HOME_SETTINGS,customLayouts:[custom],activeLayoutId:custom.id};
  const pinned=normalizeHomeSettings(toggleHomeFavorite(settings,"soloLayers"));
  expect(getActiveHomeLayout(pinned).groups.slice(1)).toEqual(original.groups);
  expect(pinned.builtInLayoutOverride).toBeUndefined();
  expect(getActiveHomeLayout(toggleHomeFavorite(pinned,"soloLayers")).groups).toEqual(original.groups);
});

it("runs fixed spacing directly from Home, leaving equal gaps disabled for a pair",async()=>{
  await render(); await pin("distributeLayers");
  const run=await render(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"distributeLayers",token:"17-1",compName:"Test",
    rows:[{index:1,name:"A"},{index:4,name:"B"}]}});
  await act(async()=>ui(".tool-group:first-child .tool-button").click());
  const actions=document.querySelectorAll<HTMLButtonElement>(".distribution-buttons button");
  expect(actions[0].disabled).toBe(true);
  const input=ui(".layer-distribution input") as HTMLInputElement;
  const change=async(value:string)=>act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,value);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await change("10001");
  expect(actions[3].disabled).toBe(true);
  await change("-12,5");
  await act(async()=>actions[3].click());
  expect(run.mock.calls).toContainEqual(["layer.tools.distributeLayers",{languageId:"zh-CN",layerTool:{
    distribution:"apply",token:"17-1",axis:"y",mode:"fixed",spacing:-12.5}}]);
  expect(ui(".layer-distribution")).toBeNull();
});

it("opens a preselected property list from favorites and submits only checked transforms",async()=>{
  await render();
  expect(Array.from(document.querySelectorAll<HTMLElement>("[data-layer-section=properties] .layer-tile"),b=>b.dataset.homeTool))
    .toEqual(["copyProperties","pasteProperties","linkProperties","unlinkProperties","resetProperties","swapProperties"]);
  await pin("copyProperties");
  const run=await render(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"copyProperties",token:"10-1",compName:"Test",
    rows:[{index:1,name:"Source"}],values:[[50,50],null,[100,100],12.5,90],selectedMask:8}});
  await act(async()=>ui(".tool-group:first-child .tool-button").click());
  const rows=document.querySelectorAll<HTMLButtonElement>(".layer-properties .layer-options__rows button");
  expect(rows).toHaveLength(5);
  expect(rows[1].disabled).toBe(true);
  expect(rows[3].getAttribute("aria-pressed")).toBe("true");
  await act(async()=>rows[3].click());
  const apply=ui(".layer-properties .app-dialog__button--primary") as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  await act(async()=>ui(".layer-properties .layer-options__context button").click());
  await act(async()=>rows[0].click());
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("layer.tools.copyProperties",{layerTool:{token:"10-1",propertyMask:28}});
  expect(ui(".layer-properties")).toBeNull();
});

it.each(["resetProperties","swapProperties","unlinkProperties"])("previews protected fields and runs %s from home",async key=>{
  await render();await pin(key);
  const run=await render(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{key,token:"11-1",compName:"Test",
    rows:[{index:1,name:"Left"},{index:2,name:"Right"}],values:[null,[30,15],null,45,null],
    other:key==="swapProperties"?[null,[60,30],null,0,null]:[],counts:[0,2,0,1,0],selectedMask:2,mixedMask:0}});
  await act(async()=>ui(".tool-group:first-child .tool-button").click());
  const rows=document.querySelectorAll<HTMLButtonElement>(".layer-properties .layer-options__rows button");
  expect(rows).toHaveLength(5);expect(rows[0].disabled).toBe(true);
  expect(rows[1].getAttribute("aria-pressed")).toBe("true");
  if(key==="swapProperties") expect(rows[1].textContent).toContain("60, 30 px");
  if(key==="unlinkProperties") expect(rows[3].textContent).toContain("1 层");
  await act(async()=>rows[3].click());
  await act(async()=>ui(".layer-properties .app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("layer.tools."+key,{layerTool:{token:"11-1",propertyMask:10}});
  expect(ui(".layer-properties")).toBeNull();
});

it.each(["gridLayers","radialLayers"])("pins %s and runs a valid layout directly from home",async key=>{
  await render(); await pin(key);
  const run=await render(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{key,token:"19-1",compName:"Test",
    rows:[{index:1,name:"A"},{index:2,name:"B"}]}});
  await act(async()=>ui(".tool-group:first-child .tool-button").click());
  const input=ui(".layout-fields input") as HTMLInputElement;
  const click=ui(".layout-fields button:last-child") as HTMLButtonElement;
  const change=(v:string)=>act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,v);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  change("0");expect(click.disabled).toBe(true);
  change("2");expect(click.disabled).toBe(false);
  await act(async()=>click.click());
  expect(run).toHaveBeenLastCalledWith("layer.tools."+key,{languageId:"zh-CN",layerTool:{
    arrange:key,token:"19-1",...key==="gridLayers"?{columns:2,gapX:20,gapY:20,center:true}:{radius:2,start:0,sweep:360,outward:true}
  }});
  expect(ui(".layout-fields")).toBeNull();
});
