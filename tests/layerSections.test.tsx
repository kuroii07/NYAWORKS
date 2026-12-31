// @vitest-environment jsdom
import {act} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,expect,it,vi} from "vitest";
import {LanguageProvider} from "../src/i18n/LanguageProvider";
import {SettingsProvider} from "../src/settings/SettingsProvider";
import {ActionServiceProvider} from "../src/actions/ActionServiceProvider";
import type {ActionService} from "../src/actions/service";
import {velocity} from "../src/components/KeyDialog";
import {CompositionsPage} from "../src/pages/CompositionsPage";
import {AnimationPage} from "../src/pages/AnimationPage";
import {LayersPage} from "../src/pages/LayersPage";
import {HomePage} from "../src/pages/HomePage";
import {isKnownHomeToolId} from "../src/homeLayouts/catalog";
import {toggleHomeFavorite} from "../src/homeLayouts/layoutOperations";
import {getActiveHomeLayout,normalizeHomeSettings} from "../src/settings/homeSettingsStorage";
import {DEFAULT_HOME_SETTINGS} from "../src/settings/types";
import {LANGUAGE_IDS} from "../src/i18n/languages";
import {UI_COPY} from "../src/i18n/translations";
import {ToastProvider} from "../src/notifications/ToastProvider";
import {ThemeProvider} from "../src/theme/ThemeProvider";

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
let root:Root | undefined;
const render=async(home=false,animation=false,composition=false)=>{
  if(root) act(()=>root?.unmount());
  root=createRoot(document.body.appendChild(document.createElement("div")));
  const run=vi.fn<ActionService["run"]>(async (id:string)=>({success:true,message:"ok",data:id==="layer.rename.batch"
    ? {compName:"Main",rows:[]} : {count:1}}));
  await act(async()=>root?.render(<ThemeProvider><LanguageProvider><SettingsProvider><ToastProvider><ActionServiceProvider service={{run}}>
    {home?<HomePage/>:composition?<CompositionsPage/>:animation?<AnimationPage/>:<LayersPage/>}
  </ActionServiceProvider></ToastProvider></SettingsProvider></LanguageProvider></ThemeProvider>));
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

it("runs the animation tools with isolated section preferences",async()=>{
  const run=await render(false,true);
  const keys=["separateDimensions","copyKeys","reverseKeys","cloneKeys","spaceKeys","staggerKeys","valueKeys","curveKeys","isolatePaths","elasticScale","wiggle","overshoot","bounceMotion","spinMotion","swingMotion","followMotion","universalLoop","stepMotion","markerTrigger","loopMotion","arrowMotion","typeMotion","numberMotion","fadeMotion","blinkMotion","expressionLibrary","transferExpressions","switchExpressions","locateExpressions","repairExpressions","bakeExpressions","removeExpressions","removeEffects","removeKeys","removeMasks","removeMarkers","resetTransforms","batchCleanup"];
  expect(Array.from(document.querySelectorAll<HTMLElement>("[data-home-tool]"),b=>b.dataset.homeTool)).toEqual(keys);
  for(const key of keys){
    await act(async()=>ui("[data-home-tool="+key+"]").click());
    expect(run).toHaveBeenLastCalledWith("animation."+key,undefined);
    if(key==="cloneKeys"){
      await act(async()=>{ui("[data-home-tool=cloneKeys]").dispatchEvent(new MouseEvent("click",{bubbles:true,altKey:true}));});
      expect(run).toHaveBeenLastCalledWith("animation.cloneKeys",{layerTool:{keys:"reverseClone"}});
    }
    if(key==="copyKeys" || key==="curveKeys"){
      expect(ui("[role=dialog]")).toBeTruthy();
      if(key==="curveKeys"){
        await act(async()=>ui(".key-presets button").click());
        expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:[.3333,0,.6667,1]}});
      } else {
        await act(async()=>ui(".key-wide:last-child").click());
        expect(run).toHaveBeenLastCalledWith("animation.pasteReversedKeys",undefined);
      }
      await act(async()=>ui(".app-dialog__button--secondary").click());
    }
  }
  await act(async()=>ui("summary").click());
  expect(localStorage.getItem("nyaworks.animation.sections.v1")).toContain("keyframes");
  expect(localStorage.getItem("nyaworks.layers.sections.v1")).toBeNull();
});

it("shows the copied spacing and dispatches timing without replacing the clipboard",async()=>{
  const run=await render(false,true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1}});
  await act(async()=>ui("[data-home-tool=copyKeys]").click());
  expect(ui(".key-rhythm").hasAttribute("disabled")).toBe(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:3,layers:1,rhythm:[0,5,20]}});
  await act(async()=>ui(".key-row button").click());
  expect(ui(".key-rhythm").hasAttribute("disabled")).toBe(false);
  expect(document.querySelectorAll(".key-rhythm i")).toHaveLength(3);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:6,layers:2}});
  await act(async()=>ui(".key-rhythm").click());
  expect(run).toHaveBeenLastCalledWith("animation.copyKeys",{layerTool:{keys:"rhythm"}});
  expect(document.querySelectorAll(".key-rhythm i")).toHaveLength(3);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:0,layers:0}});
  await act(async()=>ui(".key-row button:last-child").click());
  expect(ui(".key-rhythm").hasAttribute("disabled")).toBe(true);
});

it("enables in-point paste only with one copied source layer",async()=>{
  const run=await render(false,true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:4,layers:2}});
  await act(async()=>ui("[data-home-tool=copyKeys]").click());
  expect(ui(".key-wide").hasAttribute("disabled")).toBe(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1}});
  await act(async()=>ui(".key-row button").click());
  await act(async()=>ui(".key-wide").click());
  expect(run).toHaveBeenLastCalledWith("animation.pasteInKeys",undefined);
});
it("shows displacement only when the clipboard holds a supported path and routes both paste actions",async()=>{
  const run=await render(false,true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:4,layers:2}});
  await act(async()=>ui("[data-home-tool=copyKeys]").click());
  const paste=()=>Array.from(document.querySelectorAll<HTMLButtonElement>(".key-clipboard .key-wide"));
  expect(paste().map(b=>b.disabled)).toEqual([true,true,true,false]);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1}});
  await act(async()=>ui(".key-row button").click());
  expect(paste().map(b=>b.disabled)).toEqual([false,false,true,false]);
  await act(async()=>paste()[1].click());
  expect(run).toHaveBeenLastCalledWith("animation.pasteOutKeys",undefined);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1,delta:[80,-15]}});
  await act(async()=>ui(".key-row button").click());
  expect(ui(".key-count").textContent).toContain("ΔX +80");
  expect(ui(".key-count").textContent).toContain("ΔY -15");
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1,delta:[80,-15,65]}});
  await act(async()=>ui(".key-row button").click());
  expect(ui(".key-count").textContent).toContain("ΔZ +65");
  await act(async()=>paste()[2].click());
  expect(run).toHaveBeenLastCalledWith("animation.pasteRelativeKeys",undefined);
  expect(ui(".key-clipboard [role=status]").textContent).toContain("1");
  run.mockResolvedValueOnce({success:false,message:"",error:{code:"keysConflict",detail:"#5 Position"}});
  await act(async()=>paste()[2].click());
  expect(ui(".key-clipboard [role=alert]").textContent).toContain("#5 Position");
  run.mockResolvedValueOnce({success:true,message:"",data:{count:0,layers:0}});
  await act(async()=>ui(".key-row button:nth-child(2)").click());
  expect(paste().every(b=>b.disabled)).toBe(true);
  expect(ui(".key-count").textContent).not.toContain("ΔX");
});
it("previews only the current property, links scale and blocks opacity overflow",async()=>{
  const run=await render(false,true);
  const rows=[
    {name:"A",index:1,kind:1,frame:5,property:"缩放",match:"ADBE Scale",dimensions:2,values:[100,80]},
    {name:"A",index:1,kind:3,frame:6,property:"不透明度",match:"ADBE Opacity",dimensions:1,max:100,values:[80]}
  ];
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"valueKeys",token:"789-1",compName:"C",rows}});
  const click=async(s:string)=>act(async()=>ui(s).click());
  const fill=async(s:string)=>act(async()=>{
    const field=ui(".value-fields input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(field,s);
    field.dispatchEvent(new Event("input",{bubbles:true}));
  });
  const primary=".value-dialog .app-dialog__button--primary";
  await click("[data-home-tool=valueKeys]");
  expect(ui(primary).hasAttribute("disabled")).toBe(true);
  await click(".value-tabs button:last-child");
  await fill("25");
  expect(ui(".value-row output").textContent).toBe("105");
  expect(ui(primary).hasAttribute("disabled")).toBe(true);
  await click(".value-tabs button:first-child");
  await click(".value-ops button:nth-child(2)");
  await fill("1.25");
  expect(ui(".value-row output").textContent).toBe("125, 100");
  expect(run).toHaveBeenCalledTimes(1);
  expect(ui(primary).hasAttribute("disabled")).toBe(false);
});
it("previews mixed axes and lets linked scale be split before applying",async()=>{
  const run=await render(false,true);
  const rows=[2,3].map((dimensions,i)=>({name:"Layer "+i,index:i+1,kind:1,frame:0,property:"缩放",match:"ADBE Scale",
    dimensions,values:[80,90,100].slice(0,dimensions)}));
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"valueKeys",token:"789-1",compName:"C",rows}});
  await act(async()=>ui("[data-home-tool=valueKeys]").click());
  expect(ui(".value-dialog").textContent).toContain("仅 3D");
  const z=ui('.value-fields input[aria-label="Z"]');
  const step=async()=>act(async()=>{z.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",bubbles:true}));});
  const output=()=>Array.from(document.querySelectorAll(".value-row output"),n=>n.textContent);
  await step();expect(output()).toEqual(["81, 91","81, 91, 101"]);
  await act(async()=>ui(".value-fields button").click());
  await step();expect(output()).toEqual(["81, 91","81, 91, 102"]);
  await act(async()=>ui(".value-dialog .app-dialog__button--primary").click());
  expect(run).toHaveBeenCalledWith("animation.valueKeys",{layerTool:{token:"789-1",edit:[1,0,1,1,2]}});
});
it("previews selected-key timing and sends only approved deltas on Apply",async()=>{
  const run=await render(false,true);
  const rows=[0,2,4,6,8].map((start,i)=>({name:"A"+i,index:i+1,times:[start,start+6],low:0,high:40,before:null,after:null}));
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"staggerKeys",token:"123-1",display:10,playhead:12,compName:"Comp",rows}});
  await act(async()=>ui("[data-home-tool=staggerKeys]").click());
  const output=()=>Array.from(document.querySelectorAll(".stagger-track output"),el=>el.textContent);
  expect(output()).toEqual(["10 – 16","13 – 19","16 – 22","19 – 25","22 – 28"]);
  await act(async()=>ui(".stagger-orders button:nth-child(3)").click());
  expect(output()).toEqual(["16 – 22","13 – 19","10 – 16","13 – 19","16 – 22"]);
  await act(async()=>ui(".stagger-keep input").click());
  await act(async()=>ui(".stagger-number:last-child button:last-child").click());
  expect(output()).toEqual(["13 – 19","15 – 21","14 – 20","16 – 22","21 – 27"]);
  expect(run).toHaveBeenCalledTimes(1);
  const readback=(seq:number,deltas:number[])=>{
    run.mockResolvedValueOnce({success:true,message:"",data:{key:"staggerKeys",token:"123-"+seq,display:10,
      playhead:12,compName:"Comp",rows:rows.map((r,i)=>({...r,times:r.times.map(n=>n+deltas[i])}))}});
  };
  const apply=()=>act(async()=>ui(".app-dialog__button--primary").click());
  run.mockResolvedValueOnce({success:true,message:"ok",data:{count:6}});
  readback(2,[3,3,0,0,3]);
  await apply();
  expect(run).toHaveBeenNthCalledWith(2,"animation.staggerKeys",{layerTool:{token:"123-1",stagger:[3,3,0,0,3]}});
  expect(output()).toEqual(["13 – 19","15 – 21","14 – 20","16 – 22","21 – 27"]);
  expect(ui(".app-dialog__button--primary").textContent).toBe("已应用");
  expect(ui(".app-dialog__button--primary").hasAttribute("disabled")).toBe(true);
  await act(async()=>ui(".stagger-align button:first-child").click());
  expect(output()).toEqual(Array(5).fill("22 – 28"));
  run.mockResolvedValueOnce({success:true,message:"ok",data:{count:10}});
  readback(3,[12,10,8,6,4]);
  await apply();
  expect(run).toHaveBeenNthCalledWith(4,"animation.staggerKeys",{layerTool:{token:"123-2",stagger:[9,7,8,6,1],atPlayhead:true}});
  await act(async()=>ui(".stagger-align button:last-child").click());
  expect(output()).toEqual(Array(5).fill("16 – 22"));
  run.mockResolvedValueOnce({success:false,message:"stale",error:{code:"stale"}});
  await apply();
  expect(ui(".stagger-dialog [role=alert]").textContent).toContain("读取");
  readback(4,[0,0,0,0,0]);
  await act(async()=>ui(".app-dialog__button--tertiary").click());
  expect(output()).toEqual(Array(5).fill("16 – 22"));
  await act(async()=>ui(".stagger-anchors button:nth-child(2)").click());
  expect(output()).toEqual(Array(5).fill("18 – 24"));
  await act(async()=>ui(".app-dialog__button--secondary").click());
  expect(document.querySelector(".stagger-dialog")).toBeNull();
});
it("shows the exact curve and random key times, preserves the roll and only writes on Apply",async()=>{
  const run=await render(false,true);
  const rows=Array.from({length:6},(_,i)=>({name:"A"+i,index:i+1,times:[i,i+6],low:0,high:50,before:null,after:null}));
  const data={key:"staggerKeys",token:"456-1",display:0,playhead:12,compName:"Comp",rows};
  run.mockResolvedValueOnce({success:true,message:"",data});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  const starts=()=>Array.from(document.querySelectorAll(".stagger-track output"),el=>Number(el.textContent?.split(" ")[0]));
  await click("[data-home-tool=staggerKeys]");
  await click("[data-timing=curve]");
  expect(starts()).toEqual([0,1,3,7,13,20]);
  expect(document.querySelectorAll(".stagger-ruler i")).toHaveLength(6);
  await click(".stagger-presets button:nth-child(2)");
  expect(starts()).toEqual([0,7,13,17,19,20]);
  await act(async()=>{ui(".stagger-plot button").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",shiftKey:true,bubbles:true}));});
  expect(starts()).not.toEqual([0,7,13,17,19,20]);
  await click("[data-timing=random]");
  const initial=starts();
  await click(".stagger-shuffle button");
  const chosen=starts();
  expect(chosen).not.toEqual(initial);
  await click(".stagger-shuffle input");
  expect(starts()).toEqual([...chosen].sort((a,b)=>a-b));
  await click(".stagger-shuffle input");
  expect(starts()).toEqual(chosen);
  expect(run).toHaveBeenCalledTimes(1);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:10}});
  run.mockResolvedValueOnce({success:true,message:"",data:{...data,token:"456-2",
    rows:rows.map((row,i)=>({...row,times:[chosen[i],chosen[i]+6]}))}});
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenNthCalledWith(2,"animation.staggerKeys",{layerTool:{token:"456-1",stagger:chosen.map((v,i)=>v-i)}});
  expect(starts()).toEqual(chosen);
  expect(ui(".app-dialog__button--primary").textContent).toBe("已应用");
  await click("[data-timing=even]");
  expect(starts()).toEqual([0,3,6,9,12,15]);
});
const openCurves=async()=>{
  const run=await render(false,true);
  await act(async()=>ui("[data-home-tool=curveKeys]").click());
  return run;
};
const sliders=()=>Array.from(document.querySelectorAll<HTMLInputElement>(".key-slider input"));
const slide=(index:number,value:number)=>act(()=>{
  const input=sliders()[index];
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,String(value));
  input.dispatchEvent(new Event("input",{bubbles:true}));
});
const handle=(index:number)=>document.querySelectorAll<SVGCircleElement>(".key-plot circle")[index];
function drag(index:number,dx:number,dy:number,press?:[number,number],selected=index,modifiers:MouseEventInit={}){
  const node=handle(index);
  const svg=node.ownerSVGElement!;
  const [px,py]=press ?? [Number(node.getAttribute("cx")),Number(node.getAttribute("cy"))];
  Object.assign(svg,{getScreenCTM:()=>({a:1,d:1,e:30,f:40})});
  Object.assign(node,{setPointerCapture:vi.fn()});
  for(const [type,x,y] of [["pointerdown",0,0],["pointermove",dx,dy],["pointerup",dx,dy]] as const){
    act(()=>{node.dispatchEvent(new MouseEvent(type,{...modifiers,bubbles:true,clientX:30+px+x,clientY:40+py+y}));});
    const active=document.querySelectorAll(".key-plot circle[data-dragging]");
    expect(Array.from(active)).toEqual(type==="pointerup" ? [] : [handle(selected)]);
  }
}
it("keeps the opposite value handle and grid fixed past the edge, including the reported curve",async()=>{
  const run=await openCurves();
  expect(document.querySelector(".key-editor input.key-wide")).toBeNull();
  const left=()=>[handle(0).getAttribute("cx"),handle(0).getAttribute("cy"),ui(".key-reference").getAttribute("d")];
  const original=left();
  drag(1,40,140);
  expect(left()).toEqual(original);
  expect(handle(1).getAttribute("cy")).toBe("100");
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:[.3333,0,.999,0]}});
  const curve=[.50906,.12546,.999,-1.53319];
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,layers:1,curve}});
  await act(async()=>ui(".app-dialog__button--tertiary").click());
  const loaded=left();
  expect(handle(1).getAttribute("cy")).toBe("100");
  drag(1,0,35);
  expect(left()).toEqual(loaded);
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve}});
});

const command=async(index:number)=>act(async()=>ui(".key-tools button:nth-child("+index+")").click());
it("previews directional presets without writing, including in library view",async()=>{
  const run=await openCurves();
  run.mockClear();
  await act(async()=>ui(".key-library input").click());
  await act(async()=>ui(".key-library button").click());
  await act(async()=>ui(".key-presets button:nth-child(4)").click());
  expect(ui(".key-playing").style.animationTimingFunction).toContain("0.7");
  expect(ui(".key-presets button[aria-current=true]").textContent).toBe("Expo");
  await act(async()=>ui(".key-compact").click());
  expect(document.querySelector(".key-plot")).toBeNull();
  await act(async()=>ui(".key-library button:last-child").click());
  await act(async()=>ui(".key-presets button:nth-child(4)").click());
  await act(async()=>ui(".key-compact").click());
  expect(ui(".key-plot")).toBeTruthy();
  expect(run).not.toHaveBeenCalled();
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:[.16,1,.3,1]}});
});
it("keeps copy, flip, history and Shift preview local until Apply",async()=>{
  const run=await openCurves();
  run.mockClear();
  await act(async()=>{ui(".key-presets button:last-child").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
  const original=ui(".key-line").getAttribute("d");
  await command(5);
  await command(3);
  expect(ui(".key-line").getAttribute("d")).not.toBe(original);
  await command(1);
  expect(ui(".key-line").getAttribute("d")).toBe(original);
  await command(2);
  expect(ui(".key-line").getAttribute("d")).not.toBe(original);
  await command(6);
  expect(ui(".key-line").getAttribute("d")).toBe(original);
  await command(1);
  slide(0,45);
  expect(ui(".key-tools button:nth-child(2)").hasAttribute("disabled")).toBe(true);
  expect(run).not.toHaveBeenCalled();
});
it("mirrors both views and groups pointer changes into a single undo",async()=>{
  await openCurves();
  act(()=>{sliders()[0].dispatchEvent(new MouseEvent("pointerdown",{bubbles:true}));});
  slide(0,50);
  slide(0,60);
  await command(1);
  expect(sliders()[0].value).toBe("33.33");
  drag(0,15,-25,undefined,0,{ctrlKey:true});
  expect(handle(1).getAttribute("cy")).toBe("25");
  expect(sliders()[0].value).toBe(sliders()[2].value);
  await act(async()=>ui(".key-tabs button:nth-child(2)").click());
  await command(4);
  drag(1,15,-25);
  expect(speedValues()[0]).toBe(speedValues()[1]);
  expect(sliders()[0].value).toBe(sliders()[2].value);
});

const speedValues=()=>[0,1].map(i=>Number(handle(i).getAttribute("aria-valuenow")));
const nudgeSpeed=(i:number,key:string)=>act(()=>{
  handle(i).dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true}));
});
it("keeps the same grid and three influence controls when switching curves",async()=>{
  await openCurves();
  const original=sliders();
  const grid=ui(".key-plot");
  expect(original).toHaveLength(3);
  for(const tab of [2,1]){
    await act(async()=>ui(".key-editor .key-row button:nth-child("+tab+")").click());
    expect(ui(".key-plot")).toBe(grid);
    expect(grid.className).toBe("key-plot");
    expect(sliders()).toHaveLength(3);
    sliders().forEach((input,i)=>expect(input).toBe(original[i]));
    expect(document.querySelectorAll(".key-slider-heading span")).toHaveLength(tab===2 ? 1 : 0);
  }
});

it("snaps speed handles to the drag axis, rest and average with a manual bypass",async()=>{
  await openCurves();
  await act(async()=>ui(".key-tabs button:nth-child(2)").click());
  expect(ui(".key-legend").textContent).toContain("0×");
  expect(ui(".key-legend").textContent).toContain("1×");
  drag(0,20,4);
  expect(speedValues()[0]).toBe(0);
  const x=handle(0).getAttribute("cx");
  drag(0,3,-16);
  expect(handle(0).getAttribute("cx")).toBe(x);
  expect(speedValues()[0]).toBe(1);
  drag(0,0,17);
  expect(speedValues()[0]).toBe(0);
  drag(0,0,-2,undefined,0,{altKey:true});
  expect(speedValues()[0]).toBe(.12);
  drag(0,15,-11,undefined,0,{shiftKey:true});
  expect(speedValues()[0]).toBe(.12);
  await act(async()=>ui(".key-snap").click());
  expect(ui(".key-snap").getAttribute("aria-pressed")).toBe("false");
  drag(0,0,-2);
  expect(speedValues()[0]).toBe(.24);
});

it("drags speed handles on both axes without changing the opposite side or the sync slider",async()=>{
  const run=await openCurves();
  slide(1,60);
  slide(0,25);
  slide(2,70);
  expect(sliders().map(el=>Number(el.value))).toEqual([25,60,70]);
  await act(async()=>ui(".key-editor .key-row button:nth-child(2)").click());
  expect(document.querySelectorAll(".key-plot circle")).toHaveLength(2);
  const right=handle(1).getAttribute("cy");
  drag(0,15,-25);
  expect(handle(1).getAttribute("cy")).toBe(right);
  expect(speedValues()).toEqual([1.5,0]);
  expect(sliders().map(el=>Number(el.value))).toEqual([40,60,70]);
  drag(1,20,-25);
  expect(speedValues()).toEqual([1.5,1.5]);
  expect(sliders().map(el=>Number(el.value))).toEqual([40,60,50]);
  slide(1,90);
  expect(speedValues()).toEqual([1.5,1.5]);
  expect(sliders().map(el=>Number(el.value))).toEqual([90,90,90]);
  await act(async()=>ui(".key-editor .key-row button").click());
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:[.9,1.35,.1,-.35]}});
});

it("picks the nearest overlapping speed handle and keeps it through a crossing",async()=>{
  await openCurves();
  await act(async()=>ui(".key-editor .key-row button:nth-child(2)").click());
  const values=()=>[...speedValues(),...sliders().map(el=>Number(el.value))];
  // The In circle is painted last, so it receives the event even over Out.
  slide(1,49.1);
  drag(1,20,0,[48,67],0);
  expect(values()).toEqual([0,0,69.1,49.1,49.1]);
  slide(1,51);
  drag(1,10,0,[52,67],0);
  expect(values()).toEqual([0,0,61,51,51]);
  slide(1,50);
  drag(1,-10,0,[48,67],0);
  expect(values()).toEqual([0,0,40,50,50]);
  slide(1,55);
  slide(1,50);
  drag(1,10,0,[52,67]);
  expect(values()).toEqual([0,0,50,50,40]);
});

it("keeps overshoot presets editable and applies the saved curve after switching views",async()=>{
  const run=await openCurves();
  const back=[.68,-.55,.265,1.55];
  await act(async()=>ui(".key-presets button:last-child").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:back}});
  expect(Number(handle(0).getAttribute("cy"))).toBeCloseTo(100);
  expect(Number(handle(1).getAttribute("cy"))).toBeCloseTo(0);
  const name=ui(".key-save input");
  act(()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(name,"Saved Back");
    name.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await act(async()=>ui(".key-save button").click());
  await act(async()=>ui(".key-presets button").click());
  await act(async()=>ui(".key-editor .key-row button:nth-child(2)").click());
  expect(ui(".key-custom .key-thumb path").getAttribute("d")).toBe(ui(".key-presets button:last-child path").getAttribute("d"));
  await act(async()=>ui(".key-custom .key-apply").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:back}});
});

it("renders stored value and speed thumbnails without migrating data and deletes independently",async()=>{
  const key="nyaworks.animation.curves.v1";
  const saved=[{name:"123",curve:[.001,0,0,1.03]},{name:"Back motion",curve:[.68,-.55,.265,1.55]}];
  localStorage.setItem(key,JSON.stringify(saved));
  const run=await openCurves();
  const shapes=()=>Array.from(document.querySelectorAll(".key-custom .key-thumb path"),p=>p.getAttribute("d")!);
  const values=shapes();
  expect(values).toHaveLength(2);
  expect(values[0]).not.toBe(values[1]);
  expect(ui(".key-custom .key-apply").textContent).toBe("123");
  await act(async()=>ui(".key-editor .key-row button:nth-child(2)").click());
  expect(shapes()[0]).not.toBe(values[0]);
  expect(shapes().join("")).not.toMatch(/NaN|Infinity/);
  expect(localStorage.getItem(key)).toBe(JSON.stringify(saved));
  await act(async()=>ui(".key-custom .key-apply").click());
  expect(run).toHaveBeenLastCalledWith("animation.curveKeys",{layerTool:{keys:"apply",curve:saved[0].curve}});
  const count=run.mock.calls.length;
  await act(async()=>ui(".key-custom .key-remove").click());
  expect(run.mock.calls.length).toBe(count);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(saved.slice(1));
  expect(shapes()).toHaveLength(1);
});

it("shows a finite peak and preserves fine speed control after fitting at full influence",async()=>{
  const peak=velocity([1,0,0,1])[80][1];
  expect(peak).toBeGreaterThan(10);
  expect(peak).toBeLessThan(50);
  expect(velocity([1,1,0,0])[80][1]).toBeCloseTo(1);
  await openCurves();
  await act(async()=>ui(".key-editor .key-row button:nth-child(2)").click());
  slide(1,100);
  await act(async()=>ui(".key-fit").click());
  expect(ui(".key-fit")).toBeNull();
  nudgeSpeed(0,"ArrowUp");
  nudgeSpeed(1,"ArrowDown");
  expect(speedValues()).toEqual([.01,-.01]);
  expect(ui(".key-slider-heading span").textContent).toContain("0.01×");
  expect(sliders().map(el=>Number(el.value))).toEqual([100,100,100]);
});

it("uses layer grids and remembers animation section order independently",async()=>{
  const storage="nyaworks.animation.sections.v1";
  localStorage.setItem(storage,JSON.stringify({order:["keyframes"],collapsed:["keyframes"]}));
  await render(false,true);
  expect(ui(".animation-page h1").textContent).toBe("动画");
  expect(document.querySelectorAll(".animation-page summary .layer-grip")).toHaveLength(7);
  expect(document.querySelectorAll("[data-layer-section=cleanup] .layer-tile")).toHaveLength(6);
  expect(document.querySelectorAll("[data-layer-section=keyframes] .layer-tile")).toHaveLength(7);
  expect(ui("[data-layer-section=curves] .layer-tile").dataset.homeTool).toBe("curveKeys");
  expect(ui("[data-layer-section=keyframes]").hasAttribute("open")).toBe(false);
  await act(async()=>{ui("[data-layer-section=curves] summary").dispatchEvent(
    new KeyboardEvent("keydown",{key:"ArrowUp",altKey:true,bubbles:true,cancelable:true}));});
  await render(false,true);
  expect(ui("[data-layer-section]").dataset.layerSection).toBe("curves");
  expect(JSON.parse(localStorage.getItem(storage)!)).toEqual({order:["curves","keyframes","motion","loops","graphics","expressions","cleanup"],collapsed:["keyframes"]});
  expect(localStorage.getItem("nyaworks.layers.sections.v1")).toBeNull();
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

it("keeps filtered folds temporary and respects saved order on both pages",async()=>{
  for(const animation of [false,true]){
    await render(false,animation);
    const button=(title:string)=>ui('.layers-controls [title="'+title+'"]');
    await act(async()=>button("全部收起").click());
    expect(document.querySelectorAll("details[open]")).toHaveLength(0);
    await act(async()=>button("搜索本页").click());
    const input=ui(".layers-heading input");
    const search=async(text:string)=>act(async()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,text);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    });
    await search(animation?"pingpong":"错帧");
    expect(document.querySelectorAll("details[open]:not([hidden])")).toHaveLength(1);
    expect(ui("details[open]:not([hidden]) [data-home-tool]:not([data-filtered])").dataset.homeTool).toBe(animation?"universalLoop":"offset");
    await act(async()=>button("全部收起").click());
    await search("absolutely-no-matches");
    expect(ui("[role=status]").textContent).toContain("没有匹配");
    await search(animation?"回弹":"父级");
    expect(document.querySelectorAll("details[open]:not([hidden]) [data-home-tool]:not([data-filtered])")).toHaveLength(animation?1:3);
    await act(async()=>button("关闭搜索").click());
    expect(document.querySelectorAll("details[open]")).toHaveLength(0);
    await act(async()=>button("全部展开").click());
    expect(document.querySelectorAll("details[open]")).toHaveLength(animation?7:9);
  }
});

it("limits spring axes and key ranges to the common selection and submits the chosen mode",async()=>{
  const run=await render(false,true);
  const open=async(key:string,dimensions:number[])=>{
    const rows=dimensions.map((axes,i)=>({index:i+1,name:"Card "+i,property:"Scale",keys:i+3,axes,markers:i+1,linked:false,fixed:false,prior:null}));
    run.mockResolvedValueOnce({success:true,message:"",data:{key,compName:"Main",token:"123-1",rows}});
    await act(async()=>ui('[data-home-tool="'+key+'"]').click());
  };
  await open("elasticScale",[2,3]);
  expect(document.querySelectorAll(".motion-modes button")).toHaveLength(3);
  await act(async()=>ui(".app-dialog__button--secondary").click());
  await open("elasticScale",[3]);
  await act(async()=>ui(".motion-modes button:last-child").click());
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.elasticScale",{layerTool:{token:"123-1",motion:[2,30,0,3]}});
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"universalLoop",compName:"Main",token:"123-2",rows:[
    {index:1,name:"clip.mov",property:"",media:true,keys:0,seconds:2,until:10,linked:false,fixed:false,prior:null}]}});
  await act(async()=>ui('[data-home-tool="universalLoop"]').click());
  expect(ui(".motion-rows").textContent).toContain("2 s → 10 s");
  expect(document.querySelector(".motion-field")).toBeNull();
  await act(async()=>ui(".motion-modes button:last-child").click());
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.universalLoop",{layerTool:{token:"123-2",motion:[1]}});
  await open("universalLoop",[2,3]);
  await act(async()=>ui(".motion-modes button:last-child").click());
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.universalLoop",{layerTool:{token:"123-1",motion:[1,3,1]}});
  await open("markerTrigger",[2,3]);
  expect(ui('.motion-field input[type="range"]').getAttribute("max")).toBe("1");
});


it("previews the selected text and submits each graphic tool with matching defaults",async()=>{
  const run=await render(false,true);
  const defaults={arrowMotion:[25,0,5,20,0,0],typeMotion:[3,0,1],numberMotion:[0,1250,50,2,1],fadeMotion:[12,12],blinkMotion:[2,0,10,50]};
  for(const [key,motion] of Object.entries(defaults)){
    const rows=[{index:1,name:"Title",property:"Text",sample:"¥1,250.00",fps:25,keys:0,linked:false,fixed:false,prior:null}];
    run.mockResolvedValueOnce({success:true,message:"",data:{key,compName:"Main",token:"13-1",rows}});
    await act(async()=>ui('[data-home-tool="'+key+'"]').click());
    expect(ui(".graphic-heading").textContent).toContain("运动示意");
    expect(ui(".graphic-sketch input").getAttribute("max")).toBeTruthy();
    if(key==="numberMotion")expect(ui(".graphic-sample").textContent).toMatch(/^¥[\d,]+\.\d\d$/);
    await act(async()=>ui(".app-dialog__button--primary").click());
    expect(run).toHaveBeenLastCalledWith("animation."+key,{layerTool:{token:"13-1",motion}});
  }
});

it("selects arrow swatches independently and passes both indices to AE",async()=>{
  const run=await render(false,true);
  const rows=[{index:1,name:"Guide",property:"Path",keys:0,linked:false,fixed:false,prior:null}];
  run.mockResolvedValueOnce({success:true,message:"",data:{key:"arrowMotion",compName:"Main",token:"13-2",rows}});
  await act(async()=>ui('[data-home-tool="arrowMotion"]').click());
  for(const [name,index] of [["线条样式",8],["箭头样式",9]] as const){
    await act(async()=>ui('button[aria-label="'+name+'"]').click());
    expect(document.querySelectorAll('[role="option"] .arrow-swatch svg')).toHaveLength(13);
    await act(async()=>ui('[data-option-index="'+index+'"]').click());
  }
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("animation.arrowMotion",{layerTool:{token:"13-2",motion:[25,0,5,20,8,9]}});
});

it("protects pasted expressions and supports optional removal picks without extra consent",async()=>{
  const run=await render(false,true);
  const clip={name:"Source",property:"Opacity",sample:"value/2",enabled:true};
  const row={...clip,index:1,original:true,compatible:true,invalid:false};
  const rows=[row,{...row,index:2,sample:"",enabled:false},{...row,index:3,compatible:false}];
  const dialog=(key:string)=>run.mockResolvedValueOnce({success:true,message:"",data:{key,clip:key==="transferExpressions"?clip:null,
    compName:"Main",token:"22-1",saved:[],rows}});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  dialog("transferExpressions");
  await click("[data-home-tool=transferExpressions]");
  expect(Array.from(document.querySelectorAll<HTMLInputElement>(".expr-list input"),i=>i.checked)).toEqual([false,true,false]);
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenLastCalledWith("animation.transferExpressions",{layerTool:{token:"22-1",expression:"paste",picks:[1]}});
  await click("[data-home-tool=removeExpressions]");
  expect(run).toHaveBeenLastCalledWith("animation.removeExpressions",undefined);
  expect(ui("[role=dialog]")).toBeNull();
  dialog("removeExpressions");
  await act(async()=>{ui("[data-home-tool=removeExpressions]").dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
  expect(run).toHaveBeenLastCalledWith("animation.removeExpressions",{layerTool:{expressionPreview:true}});
  expect(ui(".expr-confirm")).toBeNull();
  expect(ui(".app-dialog__button--tertiary")).toBeNull();
  await click(".expr-list input");
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenLastCalledWith("animation.removeExpressions",{layerTool:{token:"22-1",expression:"remove",picks:[1,2]}});
});
it("merges expression switches, refreshes saved states after apply and restores without current selection",async()=>{
  const run=await render(false,true);
  expect(document.querySelector('[data-home-tool=bypassExpressions]')).toBeNull();
  const row={index:1,name:"A",property:"Opacity",sample:"value",enabled:true,original:true,compatible:false,invalid:false};
  const review=(rows:typeof row[],saved:typeof row[],token="23-1")=>({success:true,message:"",data:{key:"switchExpressions",rows,saved,clip:null,compName:"Main",token}});
  run.mockResolvedValueOnce(review([row],[]));
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  await click('[data-home-tool=switchExpressions]');
  const modes=()=>Array.from(document.querySelectorAll<HTMLButtonElement>('.expr-dialog .layer-options__choices button'));
  expect(modes().map(b=>b.textContent)).toEqual(["全部启用","全部禁用","恢复原状态"]);
  expect(modes()[2].disabled).toBe(true);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:1}}).mockResolvedValueOnce(review([{...row,enabled:false}],[{...row,enabled:false}],"23-2"));
  await click('.app-dialog__button--primary');
  expect(run.mock.calls[run.mock.calls.length-2]).toEqual(["animation.switchExpressions",{layerTool:{token:"23-1",expression:"disable",picks:[0]}}]);
  expect(document.querySelector('[role=dialog]')).toBeTruthy();
  expect(modes()[2].disabled).toBe(false);
  run.mockResolvedValueOnce(review([],[{...row,enabled:false}],"23-3"));
  await click('.app-dialog__button--tertiary');
  expect(modes()[0].disabled).toBe(true);
  expect(modes()[1].disabled).toBe(true);
  expect(modes()[2].getAttribute('aria-pressed')).toBe('true');
  run.mockResolvedValueOnce({success:true,message:"",data:{count:1}});
  await click('.app-dialog__button--primary');
  expect(run).toHaveBeenLastCalledWith("animation.switchExpressions",{layerTool:{token:"23-3",expression:"restore",picks:[0]}});
  expect(document.querySelector('[role=dialog]')).toBeNull();
});

it("opens a preview only on Shift-click and submits batch categories without a checkbox",async()=>{
  const run=await render(false,true);
  const mock=(mask:number,token:string)=>{
    const items=mask?[{bit:1,label:"Bloom",count:1}]:[];
    run.mockResolvedValueOnce({success:true,message:"",data:{cleanup:true,key:"batchCleanup",token,compName:"Intro",
      options:{mask,fields:31,selectedOnly:false,propertiesOnly:false},total:items.length,rows:[{index:1,name:"A",locked:false,skipped:0,items}]}});
  };
  const click=async(s:string)=>act(async()=>ui(s).click());
  for(const key of ["removeKeys","removeEffects","removeMasks","removeMarkers","resetTransforms"]){
    const button=ui("[data-home-tool="+key+"]");
    expect(button.hasAttribute("aria-haspopup")).toBe(false);
    await act(async()=>button.click());
    expect(run).toHaveBeenLastCalledWith("animation."+key,undefined);
    expect(ui("[role=dialog]")).toBeNull();
    await act(async()=>{button.dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true}));});
    expect(run).toHaveBeenLastCalledWith("animation."+key,{layerTool:{cleanup:expect.objectContaining({op:"scan",propertiesOnly:false})}});
  }
  const primary=".cleanup-dialog .app-dialog__button--primary";
  mock(0,"16-1");await click("[data-home-tool=batchCleanup]");
  expect(ui(primary).hasAttribute("disabled")).toBe(true);
  expect(document.querySelectorAll(".cleanup-options [aria-pressed=true]")).toHaveLength(0);
  mock(1,"16-2");await click(".cleanup-options button");
  expect(run).toHaveBeenLastCalledWith("animation.batchCleanup",{layerTool:{cleanup:{op:"scan",mask:1,fields:31,selectedOnly:false,propertiesOnly:false}}});
  expect(ui(".cleanup-dialog input")).toBeNull();
  expect(ui(".cleanup-dialog .app-dialog__button--tertiary")).toBeNull();
  expect(ui(primary).hasAttribute("disabled")).toBe(false);
  mock(5,"16-3");await click(".cleanup-options button:nth-child(3)");
  await click(primary);
  expect(run).toHaveBeenLastCalledWith("animation.batchCleanup",{layerTool:{cleanup:{op:"apply",token:"16-3",total:1,confirm:true}}});
  expect(ui(".cleanup-dialog")).toBeNull();
});

it("synchronizes an open library without resetting the template, and ignores a result after close",async()=>{
 const run=await render(false,true);
 const initial={utility:true,key:"expressionLibrary",token:"1-1",scope:"selection",rows:[],compName:"Main",fps:25,start:0,end:40,maxFrame:49,recoverable:0};
 const next={...initial,token:"1-2",rows:[{name:"Title",index:1,property:"位置",matchName:"ADBE Position",type:"vector",keys:0,enabled:false,locked:false,error:"",candidate:null,rule:"",code:""}]};
 run.mockResolvedValueOnce({success:true,message:"",data:initial});
 await act(async()=>ui("[data-home-tool=expressionLibrary]").click());
 await act(async()=>ui('button[title="随机抖动"]').click());
 expect(ui(".eu-hint").textContent).toContain("选择图层或属性");
 run.mockResolvedValueOnce({success:true,message:"",data:next});
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 expect(run).toHaveBeenLastCalledWith("animation.expressionLibrary",{layerTool:{utility:{op:"sync",token:"1-1"}}});
 expect(ui(".eu-hint").textContent).toContain("Title");
 expect((ui(".app-dialog__button--primary") as HTMLButtonElement).disabled).toBe(false);
 run.mockResolvedValueOnce({success:false,message:""});
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 expect(ui(".eu-hint").textContent).toContain("同步失败");
 expect((ui(".app-dialog__button--primary") as HTMLButtonElement).disabled).toBe(true);
 let finish!:()=>void;
 run.mockImplementationOnce(()=>new Promise(resolve=>{finish=()=>resolve({success:true,message:"",data:initial});}));
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 await act(async()=>ui(".app-dialog__button--secondary").click());
 await act(async()=>{finish();});
 expect(document.querySelector("[role=dialog]")).toBeNull();
});

it("shares composition commands, modifier clicks and favorites across the two pages",async()=>{
  const run=await render(false,false,true);
  const keys=["precompose","unprecompose","duplicateComp","compExport","autoCrop","compSize","compFps","compGuides","compOptions","workFromLayers","resetWorkArea","compDuration","workFromKeys","trimWorkArea","endToLayers","childComp","parentComp","locateComp","compUsage","sameSourceLayers"];
  expect(Array.from(document.querySelectorAll<HTMLElement>("[data-home-tool]"),b=>b.dataset.homeTool)).toEqual(keys);
  for(const key of keys){
    await act(async()=>ui("[data-home-tool="+key+"]").click());
    if(key==="precompose" || key==="unprecompose"){
      expect(run).toHaveBeenLastCalledWith("layer."+key+"Selected",{languageId:"zh-CN",layerModifier:"none"});
    }else expect(run).toHaveBeenLastCalledWith("composition."+key,undefined);
  }
  for(const modifier of ["ctrl","shift","alt"]){
    await act(async()=>{ui("[data-home-tool=precompose]").dispatchEvent(new MouseEvent("click",{bubbles:true,[modifier+"Key"]:true}));});
    expect(run).toHaveBeenLastCalledWith("layer.precomposeSelected",{languageId:"zh-CN",layerModifier:modifier});
  }
  await pin("compDuration");
  const home=await render(true);
  await act(async()=>ui(".tool-group .tool-button").click());
  expect(home).toHaveBeenCalledWith("composition.compDuration",undefined);
});
it("previews shorter durations without extra checks and sends only valid edits",async()=>{
  const run=await render(false,false,true);
  run.mockResolvedValueOnce({success:true,message:"",data:{kind:"size",media:null,project:false,token:"15-1",skipped:0,
    rows:[{id:1,name:"Scene",width:1920,height:1080,par:1,blocked:"",refs:0,seconds:10,frame:.04,layers:[{name:"Last",index:1,end:8}]}]}});
  await act(async()=>ui("[data-home-tool=compDuration]").click());
  const input=ui(".comp-params input"),apply=ui(".app-dialog__button--primary") as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,"5");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(ui(".comp-row").textContent).toContain("125 f");
  expect(ui(".comp-warning").textContent).toContain("Last");
  expect(run).toHaveBeenCalledTimes(1);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:1,name:"",next:{kind:"size",media:null,project:false,token:"15-2",skipped:0,
    rows:[{id:1,name:"Scene",width:1920,height:1080,par:1,blocked:"",refs:0,seconds:5,frame:.04,layers:[]}]}}});
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("composition.compDuration",{composition:{op:"apply",token:"15-1",unit:"seconds",mode:"set",amount:5}});
  expect(ui("[role=dialog] [role=status]").textContent).toContain("已应用");
});

it("keeps export names visible during checks but only submits the current plan",async()=>{
  const run=await render(false,false,true);
  const review={success:true,message:"",data:{kind:"exportReview",project:true,ready:true,skipped:0,
    directory:"D:/work",token:"t",title:"Demo",rows:[{id:1,name:"Demo",width:100,height:100}]}};
  const plan=(path:string)=>({success:true,message:"",data:{kind:"exportPlan",files:[path]}});
  run.mockResolvedValueOnce(review).mockResolvedValueOnce(plan("Demo.aep"));
  vi.useFakeTimers();
  try{
    const tick=()=>act(async()=>{await vi.advanceTimersByTimeAsync(150);});
    const button=()=>ui(".ce-dialog .app-dialog__button--primary") as HTMLButtonElement;
    await act(async()=>ui("[data-home-tool=compExport]").click());
    expect(ui(".ce-placeholder")).toBeTruthy();
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain("1");
    await tick();
    expect(button().disabled).toBe(false);
    await act(async()=>ui(".ce-dialog .layer-options__choices button").click());
    expect(ui(".ce-files").textContent).toContain("Demo.aep");
    const firstName=ui(".ce-files span");
    let finish!:()=>void;
    run.mockImplementationOnce(()=>new Promise(resolve=>{finish=()=>resolve(plan("Late.aep"));}));
    await act(async()=>ui(".ce-dialog fieldset>.ce-check input").click());
    const pending=()=>{
      expect(button().disabled).toBe(true);
      expect(ui(".ce-files").getAttribute("aria-busy")).toBe("true");
      expect(ui(".ce-placeholder")).toBeNull();
      expect(ui(".ce-files span")).toBe(firstName);
      expect(firstName.textContent).toBe("Demo.aep");
      button().click();
      expect(ui(".ce-summary")).toBeNull();
    };
    pending();
    await tick();
    run.mockResolvedValueOnce(review).mockResolvedValueOnce(plan("Current.aep"));
    await act(async()=>ui(".ce-dialog .app-dialog__header button").click());
    pending();
    await tick();
    await act(async()=>finish());
    expect(ui(".ce-files").textContent).toContain("Current.aep");
    expect(button().disabled).toBe(false);
    expect(run).toHaveBeenCalledTimes(5);
    run.mockResolvedValueOnce({success:false,message:"",error:{code:"failed"}});
    await act(async()=>ui(".ce-dialog fieldset>.ce-check input").click());
    await tick();
    expect(ui(".ce-files span")).toBeNull();
    expect(button().disabled).toBe(true);
    expect(ui(".ce-files").getAttribute("aria-busy")).toBe("false");
    run.mockResolvedValueOnce(plan("Restored.aep"));
    await act(async()=>ui(".ce-dialog fieldset>.ce-check input").click());
    await tick();
    expect(ui(".ce-files span").textContent).toBe("Restored.aep");
    await act(async()=>ui(".ce-items input").click());
    expect(ui(".ce-files span")).toBeNull();
    expect(button().disabled).toBe(true);
    expect(ui(".ce-files").getAttribute("aria-busy")).toBe("false");
  }finally{vi.useRealTimers();}
});

it("retains auto crop controls but prevents applying a pending inspection",async()=>{
  const run=await render(false,false,true);
  const review={success:true,message:"",data:{kind:"crop",token:"t",scope:"source",reason:"",rows:[
    {id:1,name:"Title",frames:1,width:100,height:100,staticContent:false,blocked:""}
  ]}};
  run.mockResolvedValueOnce({success:true,message:"",data:{kind:"openCrop"}}).mockResolvedValueOnce(review);
  await act(async()=>ui("[data-home-tool=autoCrop]").click());
  const stage=ui(".ac-stage");
  let finish!:()=>void;
  run.mockImplementationOnce(()=>new Promise(resolve=>{finish=()=>resolve(review);}));
  await act(async()=>ui(".ac-dialog .app-dialog__header button").click());
  expect(ui(".ac-stage")).toBe(stage);
  const primary=ui(".ac-dialog .app-dialog__button--primary") as HTMLButtonElement;
  expect(primary.disabled).toBe(true);
  await act(async()=>finish());
  expect(primary.disabled).toBe(false);
});

it("opens Auto Crop inside the panel and never renders on open, padding edits or focus",async()=>{
  const run=await render(false,false,true);
  const data={kind:"crop",token:"static",scope:"source",reason:"",layers:1,rows:[
    {id:1,name:"Title",frames:1,width:1920,height:1080,staticContent:true,copy:true,instances:1,refs:2,blocked:""}
  ]};
  run.mockResolvedValueOnce({success:true,message:"",data:{kind:"openCrop"}})
    .mockResolvedValue({success:true,message:"",data});
  await act(async()=>ui("[data-home-tool=autoCrop]").click());
  expect(ui(".app-dialog.ac-dialog")).toBeTruthy();
  expect(document.querySelectorAll(".ac-dialog input")).toHaveLength(1);
  expect(ui(".ac-dialog").textContent).toContain("仅裁选中的层");
  await act(async()=>ui(".ac-padding button").click());
  expect(document.querySelectorAll(".ac-dialog input")).toHaveLength(4);
  await act(async()=>{window.dispatchEvent(new Event("focus"));});
  await act(async()=>ui(".ac-padding button").click());
  expect(document.querySelectorAll(".ac-dialog input")).toHaveLength(1);
  for(const [,opts] of run.mock.calls.slice(1))
    expect(opts?.composition).toEqual({op:"inspect",range:"frame",scope:"auto",shared:false});
  await act(async()=>ui(".ac-dialog .app-dialog__button--secondary").click());
  expect(ui(".ac-dialog")).toBeNull();
});

it("opens size controls in the panel and submits variants from the original in one request",async()=>{
  const run=await render(false,false,true);
  const data={kind:"size",token:"123-1",rows:[{id:2,name:"Shot",width:1920,height:1080,par:1,blocked:"",refs:2,frame:.04,seconds:10,layers:[]}],media:null,skipped:0,project:false};
  run.mockResolvedValueOnce({success:true,message:"",data});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  await click("[data-home-tool=compSize]");
  expect(ui(".sz-stage").textContent).toContain("56.25%");
  expect(ui(".sz-edit input").matches(":checked")).toBe(false);
  await click(".sz-heading button");
  await click(".sz-card:nth-child(3) .sz-pick");
  await click(".sz-card:nth-child(2) .sz-pick");
  await click(".sz-modes button:nth-child(2)");
  await click(".sz-anchor button:nth-child(6)");
  expect(ui(".sz-stage").textContent).toContain("177.78%");
  expect(ui(".sz-edit")).toBeNull();
  expect(run).toHaveBeenCalledTimes(1);
  run.mockResolvedValueOnce({success:true,message:"",data:{count:2,name:"",next:{...data,token:"123-2"}}});
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenLastCalledWith("composition.compSize",{composition:{op:"resize",mode:"fill",token:"123-1",anchor:5,original:false,
    sizes:[{width:1080,height:1920,label:"竖版"},{width:1080,height:1080,label:"方版"}]}});
  expect(ui(".sz-dialog [role=status]").textContent).toContain("已生成独立副本 × 2");
  expect(ui(".sz-stage").textContent).toContain("177.78%");
  expect(ui(".sz-edit")).toBeNull();
  expect(ui(".app-dialog__button--secondary").textContent).toBe("关闭");
  await act(async()=>{ui(".app-dialog-layer").dispatchEvent(new MouseEvent("mousedown",{bubbles:true}));});
  await click(".sz-card:nth-child(4) .sz-pick");
  expect(ui(".sz-dialog [role=status]")).toBeNull();
  expect(ui(".app-dialog__button--primary").textContent).toContain("3");
  await click(".app-dialog__button--primary");
  expect(run.mock.calls[run.mock.calls.length-1][1]?.composition).toMatchObject({token:"123-2",original:false,anchor:5,mode:"fill"});
  await click(".app-dialog__button--secondary");
  expect(ui(".sz-dialog")).toBeNull();
});

it("keeps the preset page, lock and original mode after resizing, and disarms edits on a target refresh",async()=>{
  const run=await render(false,false,true);
  const row={id:2,name:"Shot",width:1920,height:1080,par:1,blocked:"",refs:2,frame:.04,seconds:10,layers:[]};
  const data={kind:"size",token:"123-1",rows:[row],media:null,skipped:0,project:false};
  const next={...data,token:"123-2",rows:[{...row,width:1440,height:2560}]};
  run.mockResolvedValueOnce({success:true,message:"",data})
     .mockResolvedValueOnce({success:true,message:"",data:{count:1,name:row.name,next}})
     .mockResolvedValueOnce({success:true,message:"",data:{count:1,name:row.name,next:{...next,token:"123-3",rows:[{...row,width:1440,height:1440}]}}})
     .mockResolvedValueOnce({success:true,message:"",data:{...data,token:"123-4",rows:[{...row,id:12,name:"Other"}]}});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  await click("[data-home-tool=compSize]");
  await click(".sz-pager button:last-child");await click(".sz-pager button:last-child");
  await click(".sz-card:nth-child(2) .sz-pick");
  await click(".sz-fields button[aria-pressed]");await click(".sz-edit input");
  await click(".app-dialog__button--primary");
  expect(ui(".sz-source").textContent).toContain("1440 × 2560");
  expect(ui(".sz-dialog [role=status]").textContent).toContain("已修改原合成");
  expect(ui(".sz-pager").textContent).toContain("2K");
  expect(ui(".sz-fields button[aria-pressed=true]")).toBeTruthy();
  expect(ui(".sz-edit input:checked")).toBeTruthy();
  expect(ui(".app-dialog__button--primary").hasAttribute("disabled")).toBe(true);
  await click(".sz-card:nth-child(3) .sz-pick");
  await click(".app-dialog__button--primary");
  expect(run.mock.calls[run.mock.calls.length-1][1]?.composition).toMatchObject({token:"123-2",original:true,sizes:[{width:1440,height:1440}]});
  expect(ui(".sz-source").textContent).toContain("1440 × 1440");
  await click(".sz-dialog .app-dialog__header button");
  expect(ui(".sz-source").textContent).toContain("Other");
  expect(ui(".sz-edit input:checked")).toBeNull();
  expect(ui(".sz-pager").textContent).toContain("2K");
  expect(ui(".sz-fields input").getAttribute("value")).toBe("1440");
  await act(async()=>{document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));});
  expect(ui(".sz-dialog")).toBeNull();
});

it("accepts the first checkbox click after copying and never retries an edit against a changed selection",async()=>{
  const run=await render(false,false,true);
  const row={id:2,name:"Main",width:1920,height:1080,par:1,blocked:"",refs:0,frame:.04,seconds:10,layers:[]};
  const data={kind:"size",token:"123-1",rows:[row],media:null,skipped:0,project:false};
  run.mockResolvedValueOnce({success:true,message:"",data})
     .mockResolvedValueOnce({success:true,message:"",data:{count:1,name:"Copy",next:{...data,token:"123-2"}}})
     .mockResolvedValueOnce({success:false,message:"",error:{code:"stale"}})
     .mockResolvedValueOnce({success:true,message:"",data:{...data,token:"123-3",rows:[{...row,id:4,name:"Other"}]}});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  await click("[data-home-tool=compSize]");
  await click(".sz-pager button:last-child");
  await click(".app-dialog__button--primary");
  expect(ui(".sz-dialog [role=status]").textContent).toContain("Copy");
  await click(".sz-edit input");
  expect(ui(".sz-edit input:checked")).toBeTruthy();
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenCalledTimes(4);
  expect(run.mock.calls[2][1]?.composition).toMatchObject({token:"123-2",original:true});
  expect(run).toHaveBeenLastCalledWith("composition.compSize",undefined);
  expect(ui(".sz-edit input:checked")).toBeNull();
  expect(ui(".sz-source").textContent).toContain("Other");
  expect(ui(".sz-pager").textContent).toContain("1080P");
});

it("keeps sizes across pages and merges platform aliases with identical dimensions",async()=>{
  const run=await render(false,false,true);
  const data={kind:"size",token:"123-1",rows:[{id:2,name:"Shot",width:1920,height:1080,par:1,blocked:"",refs:2,frame:.04,seconds:10,layers:[]}],media:null,skipped:0,project:false};
  run.mockResolvedValueOnce({success:true,message:"",data});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  const next=()=>click(".sz-pager button:last-child");
  await click("[data-home-tool=compSize]");
  await next();await next();
  await click(".sz-card:first-child .sz-pick");
  await click(".sz-heading button");
  await next();await click(".sz-card:nth-child(3) .sz-pick");
  expect(ui(".sz-fields input").getAttribute("value")).toBe("2160");
  await next();await click(".sz-card:first-child .sz-pick");
  await click(".sz-card:nth-child(4) .sz-pick");
  expect(run).toHaveBeenCalledTimes(1);
  expect(ui(".app-dialog__button--primary").textContent).toContain("3");
  await click(".app-dialog__button--primary");
  expect(run).toHaveBeenLastCalledWith("composition.compSize",{composition:{op:"resize",mode:"fit",token:"123-1",anchor:4,original:false,
    sizes:[{width:1080,height:1920,label:"视频号"},{width:2160,height:2160,label:"方版"},{width:2560,height:1440,label:"横版"}]}});
});

it("creates named presets directly from the manager and persists them without writing to AE",async()=>{
  const run=await render(false,false,true);
  const data={kind:"size",token:"11-1",rows:[{id:3,name:"Shot",width:1920,height:1080,par:1,blocked:"",refs:0,frame:.04,seconds:10,layers:[]}],media:null,skipped:0,project:false};
  run.mockResolvedValueOnce({success:true,message:"",data});
  const click=async(selector:string)=>act(async()=>ui(selector).click());
  const fill=async(selector:string,value:string)=>act(async()=>{
    const input=ui(selector);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(input,value);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await click("[data-home-tool=compSize]");
  await click(".sz-heading button:last-child");
  await click(".app-dialog__button--primary");
  await fill(".sz-form input","新片");
  await fill(".sz-dims input","30001");
  expect(ui(".app-dialog__button--primary").hasAttribute("disabled")).toBe(true);
  await fill(".sz-dims input","1200");
  await click(".app-dialog__button--primary");
  expect(ui(".sz-pager").textContent).toContain("自定义");
  expect(ui(".sz-pick").textContent).toContain("新片");
  expect(JSON.parse(localStorage.getItem("nyaworks.compSize.v2")!).custom[0]).toMatchObject({width:1200,height:1920,label:"新片"});
  expect(run).toHaveBeenCalledTimes(1);
});

it("follows composition selections without replacing fields or repeatedly inspecting an idle target",async()=>{
  const run=await render(false,false,true);
  let selection="a",reads=0;
  run.mockImplementation(async(_id,opts)=>{
    if(opts?.composition?.op==="selection")return {success:true,message:"",data:{kind:"selection",selection}};
    reads++;
    if(selection==="none")return {success:false,message:"",error:{code:"noComp"}};
    return {success:true,message:"",data:{kind:"size",token:"123-"+reads,selection,rows:[{
      id:reads,name:selection,width:1920,height:1080,par:1,blocked:"",refs:0,frame:.04,seconds:10,layers:[]
    }],media:null,skipped:0,project:true}};
  });
  const focus=async()=>act(async()=>{window.dispatchEvent(new Event("focus"));});
  await act(async()=>ui("[data-home-tool=compSize]").click());
  const field=ui(".sz-fields input");
  await focus();await focus();
  expect(reads).toBe(1);
  await act(async()=>ui(".sz-edit input").click());
  selection="b";await focus();
  expect(ui(".sz-source b").textContent).toBe("b");
  expect(ui(".sz-fields input")).toBe(field);
  expect(ui(".sz-edit input").matches(":checked")).toBe(false);
  selection="none";await focus();
  expect(ui(".sz-source")).toBeNull();
  selection="a";await focus();expect(ui(".sz-source b").textContent).toBe("a");
  await act(async()=>ui(".sz-dialog .app-dialog__button--secondary").click());
  const total=run.mock.calls.length;
  await focus();expect(run.mock.calls).toHaveLength(total);
});

it("replaces a trim preview on focus and confirms only the new token",async()=>{
  const run=await render(false,false,true);
  const review={kind:"trim",tool:"trimWorkArea",token:"first",selection:"a",name:"Shot",frame:.04,total:250,start:50,end:125,removed:0,parents:1,affected:[]};
  run.mockResolvedValueOnce({success:true,message:"",data:review});
  await act(async()=>ui("[data-home-tool=trimWorkArea]").click());
  expect(ui(".trim-range b").textContent).toContain("75");
  run.mockResolvedValueOnce({success:true,message:"",data:{selection:"b"}})
    .mockResolvedValueOnce({success:true,message:"",data:{...review,selection:"b",token:"second",end:150}});
  await act(async()=>{window.dispatchEvent(new Event("focus"));});
  expect(ui(".trim-range b").textContent).toContain("100");
  run.mockResolvedValueOnce({success:true,message:"",data:{count:1,name:"Shot"}});
  await act(async()=>ui(".app-dialog__button--primary").click());
  expect(run).toHaveBeenLastCalledWith("composition.trimWorkArea",{composition:{op:"trim",token:"second"}});
  expect(document.querySelector(".trim-dialog")).toBeNull();
});

it("previews only changed comps and never submits other mixed settings",async()=>{
  const run=await render(false,false,true);
  const options={motionBlur:false,frameBlending:false,bgColor:[0,0,0],shutterAngle:180,shutterPhase:-90,
    preserveNestedFrameRate:false,preserveNestedResolution:true};
  const row={id:1,name:"First",width:640,height:360,par:1,blocked:"",refs:0,frame:.04,seconds:10,layers:[],options};
  const data={kind:"size",media:null,skipped:0,project:true,token:"123-1",rows:[row,
    {...row,id:2,name:"Second",options:{...options,motionBlur:true,shutterAngle:90}}]};
  run.mockResolvedValueOnce({success:true,message:"",data});
  await act(async()=>ui("[data-home-tool=compOptions]").click());
  const apply=ui(".co-dialog .app-dialog__button--primary") as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  expect(ui(".co-angles small").textContent).toBe("不同");
  await act(async()=>ui("[data-option=motionBlur] button:nth-child(2)").click());
  expect(ui(".co-impact").textContent).toContain("1 / 2");
  expect(ui(".co-impact span").textContent).toBe("First");
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("composition.compOptions",{composition:{op:"options",token:"123-1",changes:{motionBlur:true}}});
});

it("previews zeroing mixed start frames, validates every rate and sends only the requested frame",async()=>{
  const run=await render(false,false,true);
  const options={displayStartFrame:0,motionBlur:false,frameBlending:false,bgColor:[0,0,0],shutterAngle:180,shutterPhase:-90,
    preserveNestedFrameRate:false,preserveNestedResolution:true};
  const row={id:1,name:"First",width:640,height:360,par:1,blocked:"",refs:0,frame:1/30,seconds:10,layers:[],options};
  const data={kind:"size",media:null,skipped:0,project:true,token:"123-2",rows:[row,
    {...row,id:2,name:"Second",frame:.04,options:{...options,displayStartFrame:1001}}]};
  run.mockResolvedValueOnce({success:true,message:"",data});
  await act(async()=>ui("[data-home-tool=compOptions]").click());
  const apply=ui(".co-dialog .app-dialog__button--primary") as HTMLButtonElement;
  const field=ui(".co-start input") as HTMLInputElement;
  const fill=(v:string)=>act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(field,v);
    field.dispatchEvent(new Event("input",{bubbles:true}));
  });
  expect(ui(".co-start .co-label small").textContent).toBe("不同");
  await act(async()=>ui(".co-start button").click());
  expect(field.value).toBe("0");
  expect(ui(".co-impact span").textContent).toBe("Second");
  await act(async()=>ui(".co-start button:last-child").click());
  expect(apply.disabled).toBe(true);
  for(const bad of ["1.2","1e5","-270001","2158476"]){
    await fill(bad);
    expect(apply.disabled).toBe(true);
    expect(ui(".co-start [role=alert]").textContent).toContain("整数帧");
  }
  await fill("-12");
  expect(ui(".co-impact").textContent).toContain("2 / 2");
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("composition.compOptions",{composition:{op:"options",token:"123-2",changes:{displayStartFrame:-12}}});
});

it("matches a reviewed source to checked targets, resets fields on source change and previews overruns",async()=>{
  const run=await render(false,false,true);
  const options={displayStartFrame:0,motionBlur:false,frameBlending:false,bgColor:[0,0,0],shutterAngle:180,shutterPhase:-90,
    preserveNestedFrameRate:false,preserveNestedResolution:true};
  const row={id:1,name:"First",width:640,height:360,par:1,blocked:"",refs:0,frame:.04,seconds:4,layers:[],options};
  const data={kind:"size",media:null,skipped:0,project:true,token:"123-3",rows:[row,
    {...row,id:2,name:"Second",seconds:6,frame:1/30,layers:[{index:1,name:"End layer",end:5}],options:{...options,bgColor:[1,1,1]}},
    {...row,id:3,name:"Second",frame:1/30}]};
  run.mockResolvedValueOnce({success:true,message:"",data});
  const click=(s:string)=>act(async()=>ui(s).click());
  await click("[data-home-tool=compOptions]");await click("[data-match-tab]");
  const apply=ui(".co-dialog .app-dialog__button--primary") as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  await click("[data-field=duration]");
  expect(ui(".cm-targets").textContent).toContain("End layer");
  await click('[data-source="2"]');
  expect(apply.disabled).toBe(true);
  await click('[data-source="1"]');await click("[data-field=rate]");await click("[data-field=bgColor]");
  expect(ui(".cm-targets").textContent).toContain("30 FPS → 25 FPS");
  await click('[data-target="3"]');
  expect(apply.disabled).toBe(false);
  await act(async()=>apply.click());
  expect(run).toHaveBeenLastCalledWith("composition.compOptions",{composition:{op:"match",token:"123-3",source:1,targets:[2],fields:["rate","bgColor"]}});
});
