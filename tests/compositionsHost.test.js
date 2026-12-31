import {it,expect} from "vitest";
import {expressionHost} from "./fixtures/expressionHost";
import {nextFrames,validCompResult} from "../src/actions/compositions";

function fixture(){
  const {host,app,comp,a,b,undo}=expressionHost();
  const project=app.project;
  comp.name="Shot 01";comp.width=1920;comp.height=1080;
  const child=Object.assign(new comp.constructor(),{id:21,width:1280,height:720,name:"Shot 02",frameDuration:1/30,duration:6,time:0,numLayers:0,workAreaStart:0,workAreaDuration:6,usedIn:[comp]});
  const items=[comp,child];
  Object.assign(project,{item:i=>items[i-1],selection:[],showWindow(){}});
  Object.defineProperty(project,"numItems",{get:()=>items.length});
  let serial=1000;
  function duplicateLayer(c,l){
    return {...l,id:++serial,containingComp:c,selected:false,numProperties:0,
      replaceSource(source){if(this.locked || l.fail)throw Error("replace");this.source=source;}};
  }
  for(const c of items){
    c.openInViewer=()=>{project.activeItem=c;};
    c.duplicate=()=>{
      const copy=Object.assign(new comp.constructor(),{id:++serial,numLayers:c.numLayers,layer:i=>layers[i-1],remove(){items.splice(items.indexOf(copy),1);}});
      const layers=Array.from({length:c.numLayers},(_,i)=>duplicateLayer(copy,c.layer(i+1)));
      items.push(copy);return copy;
    };
  }
  for(const layer of [a,b])Object.assign(layer,{source:child,startTime:.2,stretch:100,containingComp:comp});
  for(const l of [a,b])l.duplicate=()=>{
    const copy=duplicateLayer(comp,l);
    copies.push(copy);
    copy.remove=()=>copies.splice(copies.indexOf(copy),1);
    return copy;
  };
  const copies=[];
  const run=(key,req)=>JSON.parse(host.runComposition(key,JSON.stringify(req||{})));
  const apply=(review,amount,unit="frames",mode="add")=>run("compDuration",{op:"apply",token:review.token,amount,unit,mode});
  return {run,apply,comp,child,a,b,project,items,undo,copies};
}

it("uses project selections, skips non-comps, and never falls back on a folder",()=>{
  const {project,run,items,comp,undo,a,b,child}=fixture();
  a.selected=b.selected=false;
  project.selection=[{}];
  expect(run("duplicateComp").reason).toBe("projectSelection");
  project.selection=[{},comp];
  expect(run("duplicateComp",{op:"targets"})).toMatchObject({project:true,count:1});
  expect(undo).toEqual([]);
  expect(run("duplicateComp")).toMatchObject({name:"Shot 03",skipped:1});
  expect(items[2].layer(1).source).toBe(items[3]);
  expect(items[2].layer(2).source).toBe(items[3]);
  expect(a.source).toBe(child);
  expect(run("duplicateComp").name).toBe("Shot 05");
  expect(items).toHaveLength(6);
  expect(undo).toEqual([1,0,1,0]);
});
it("rounds seconds per frame rate like the preview and validates the whole batch before editing",()=>{
  const {project,run,apply,comp,child,undo}=fixture();
  project.selection=[comp,child];
  const r=run("compDuration");
  expect(validCompResult(r)).toBe(true);
  for(const amount of [-100,-120,1.5])expect(apply(r,amount).reason).toBe("range");
  expect(undo).toEqual([]);
  expect(apply(r,-.1,"seconds").count).toBe(2);
  r.rows.forEach((row,i)=>expect(project.selection[i].duration).toBeCloseTo(nextFrames(row,"add","seconds",-.1)*row.frame));
  expect(child.workAreaDuration).toBeCloseTo(5.9);
  expect(undo).toEqual([1,0]);
  expect(apply(r,12).reason).toBe("stale");
});
it("invalidates a preview when the layers or selection change",()=>{
  const {project,run,apply,comp,child,a,undo}=fixture();
  const r=run("compDuration");
  a.outPoint=3;
  expect(apply(r,1).reason).toBe("stale");
  const fresh=run("compDuration");project.selection=[child];
  expect(apply(fresh,1).reason).toBe("stale");
  expect(undo).toEqual([]);expect(comp.duration).toBe(4);
});
it("restores the first composition on a failed second write",()=>{
  const {project,run,apply,comp,child,undo}=fixture();
  project.selection=[comp,child];
  Object.defineProperty(child,"duration",{get:()=>6,set:v=>{if(v!==6)throw Error("blocked");}});
  expect(apply(run("compDuration"),1,"seconds","set").reason).toBe("failed");
  expect([comp.duration,comp.workAreaDuration,child.workAreaDuration]).toEqual([4,2,6]);
  expect(undo).toEqual([1,0]);
});
it("rounds the work area outwards, clamps and rejects empty ranges",()=>{
  const {run,comp,a,b}=fixture();
  a.inPoint=.41;a.outPoint=1;b.inPoint=1;b.outPoint=3.15;
  expect(run("workFromLayers").ok).toBe(true);
  expect(comp.workAreaStart).toBeCloseTo(.4);
  expect(comp.workAreaDuration).toBeCloseTo(2.76);
  a.inPoint=b.inPoint=6;a.outPoint=b.outPoint=8;
  expect(run("workFromLayers").reason).toBe("outside");
  expect(run("resetWorkArea").ok).toBe(true);expect(comp.workAreaDuration).toBe(4);
  expect(run("resetWorkArea").count).toBe(0);
  a.selected=b.selected=false;
  expect(run("workFromLayers").reason).toBe("selectLayers");
});
it("restores the original instance and rejects a stale parent choice",()=>{
  const {run,comp,child,a,b,project}=fixture();
  expect(run("childComp").reason).toBe("selectChild");
  b.selected=false;
  expect(run("childComp").ok).toBe(true);
  expect(child.time).toBeCloseTo(.2);
  a.selected=false;b.selected=true;comp.time=3;
  expect(run("parentComp").ok).toBe(true);
  expect([a.selected,b.selected,comp.time]).toEqual([true,false,.4]);
  child.openInViewer();
  const result=run("parentComp");
  expect(validCompResult(result)).toBe(true);
  expect(result.options).toHaveLength(2);
  const choose={op:"choose",childId:child.id,...result.options[1]};
  b.source=null;
  expect(run("parentComp",choose).reason).toBe("stale");
  expect(project.activeItem).toBe(child);
  expect(run("parentComp").ok).toBe(true);
  expect(project.activeItem).toBe(comp);
});
it("maps remapped time and returns even if time sync was unavailable",()=>{
  const {run,a,b,child}=fixture();
  b.selected=false;a.stretch=-100;
  expect(run("childComp").notice).toBe("timeSkipped");
  expect(run("parentComp").ok).toBe(true);
  a.timeRemapEnabled=true;a.property=()=>({valueAtTime:()=>1.5});
  expect(run("childComp").ok).toBe(true);expect(child.time).toBe(1.5);
});

it("creates a separate nested tree for each selected instance",()=>{
  const {run,a,b,child,comp,items,copies,undo,project}=fixture();
  project.selection=[comp];
  a.source=b.source=comp;
  // The timeline is a separate comp with two instances of the same root.
  const timeline=Object.assign(new comp.constructor(),{selectedLayers:[a,b]});
  project.activeItem=timeline;
  const inner=[{source:child,locked:true},{source:child}];
  comp.layer=i=>inner[i-1];
  expect(run("duplicateComp",{op:"targets"})).toMatchObject({timeline:true,count:2});
  expect(undo).toEqual([]);
  expect(run("duplicateComp")).toMatchObject({count:2,total:4,issues:0,notice:"independent"});
  expect(items).toHaveLength(6);
  expect(copies[0].source).not.toBe(copies[1].source);
  expect(copies[0].source.layer(1).source).not.toBe(copies[1].source.layer(1).source);
  for(const l of copies){
    expect(l.selected).toBe(true);
    expect(l.source.layer(1).source).not.toBe(child);
    expect(l.source.layer(1).source).toBe(l.source.layer(2).source);
    expect(l.source.layer(1).locked).toBe(true);
  }
  expect(a.source).toBe(comp);expect(b.source).toBe(comp);
  expect(undo).toEqual([1,0]);
});
it("rolls back the whole batch on a failed source swap",()=>{
  const {run,a,b,child,copies,items,undo}=fixture();
  b.fail=true;
  expect(run("duplicateComp")).toMatchObject({ok:false,reason:"failed"});
  expect(items).toHaveLength(2);expect(copies).toHaveLength(0);
  expect([a.selected,b.selected]).toEqual([true,true]);
  expect(a.source).toBe(child);expect(b.source).toBe(child);
  expect(undo).toEqual([1,0]);
});
it("skips locked and non-comp layers without copying their parent",()=>{
  const {run,a,b,undo}=fixture();
  b.source={};a.locked=true;
  expect(run("duplicateComp").reason).toBe("selectCopy");expect(undo).toEqual([]);
  a.locked=false;
  expect(run("duplicateComp")).toMatchObject({count:1,skipped:1,total:1});
});
it("walks a deep hierarchy by identity even for identical names",()=>{
  const {run,items,comp,child,a,b,project}=fixture();
  a.selected=b.selected=false;project.selection=[comp];
  let node=child;
  for(let k=0;k<128;k++){
    const next=Object.assign(new comp.constructor(),{id:100+k,name:"Nested",numLayers:0});
    node.numLayers=1;node.layer=()=>({source:next});
    next.duplicate=function(){
      const layer=this.numLayers?{source:this.layer(1).source,replaceSource(value){this.source=value;}}:null;
      const result=Object.assign(new comp.constructor(),{id:5000+items.length,numLayers:this.numLayers,layer:()=>layer});
      items.push(result);return result;
    };
    items.push(next);node=next;
  }
  expect(run("duplicateComp")).toMatchObject({ok:true,total:130});
  let original=comp,clone=items[130];
  while(original.numLayers){original=original.layer(1).source;clone=clone.layer(1).source;expect(clone).not.toBe(original);}
  expect(clone.numLayers).toBe(0);
});

it("keeps seconds and scopes nested FPS changes to reviewed sources once",()=>{
  const {comp,child,run,undo}=fixture();
  for(const c of [comp,child])Object.defineProperty(c,"frameRate",{get(){return 1/this.frameDuration;},set(v){this.frameDuration=1/v;}});
  child.usedIn.push({id:98});
  const review=run("compFps");
  const change=(token,amount,sync=false)=>run("compFps",{op:"fps",token,amount,sync});
  expect(change(review.token,100).reason).toBe("fpsRange");
  expect(change(review.token,30,true).reason).toBe("stale");
  const result=change(review.token,23.976);
  expect(result.next.rows[0].seconds).toBe(4);
  expect(child.frameRate).toBeCloseTo(30);
  expect(change(review.token,25).reason).toBe("stale");
  const token=result.next.token;
  expect(run("compFps",{op:"nested",token})).toMatchObject({shared:1,rows:[{id:21}]});
  expect(change(token,50,true).count).toBe(2);
  expect(child.frameRate).toBeCloseTo(50);
  expect(comp.workAreaDuration).toBeCloseTo(2);
  expect(undo).toEqual([1,0,1,0]);
});
it("validates nested scope and increments repeated child instances once",()=>{
  const {comp,child,run,undo}=fixture();
  const token=run("compSize").token;
  const offset=()=>run("compDuration",{op:"apply",sync:true,token,unit:"frames",amount:12,mode:"add"});
  run("compDuration",{op:"nested",token});
  child.duration=5;
  expect(offset().reason).toBe("stale");
  expect(undo).toEqual([]);
  run("compDuration",{op:"nested",token});
  expect(offset().count).toBe(2);
  expect(comp.duration).toBeCloseTo(4.48);
  expect(child.duration).toBeCloseTo(5.4);
});

it("tracks same-count changes, multi-selection and project replacement without invalidating a size review",()=>{
  const {run,project,comp,child,apply,undo}=fixture();
  const probe=()=>run("compDuration",{op:"selection"}).selection;
  project.selection=[comp];
  const first=run("compDuration");
  expect(probe()).toBe(first.selection);
  project.selection=[child];
  expect(probe()).not.toBe(first.selection);
  const second=probe();
  project.selection=[child,comp];
  expect(probe()).not.toBe(second);
  project.selection=[comp];
  expect(probe()).toBe(first.selection);
  expect(undo).toEqual([]);
  expect(apply(first,1).ok).toBe(true);
  const previous=probe();
  project.rootFolder={id:0};
  expect(probe()).not.toBe(previous);
});
it("restricts guide changes to the highlighted member of the current selection",()=>{
  const {run,project,comp,child,undo}=fixture();
  const guides=r=>run("compGuides",r);
  for(const c of [comp,child])Object.assign(c,{guides:[],pixelAspect:1,
    addGuide(orientationType,position){this.guides.push({orientationType,position});}});
  project.selection=[child,comp];
  const review=guides();
  expect(review.targetId).toBe(child.id);
  const chosen=guides({op:"guideTarget",targetId:comp.id});
  const add={op:"lines",targetId:comp.id,token:chosen.token,lines:[{axis:1,pos:20}]};
  project.selection=[comp];
  expect(guides(add).reason).toBe("stale");
  expect(undo).toEqual([]);
  expect(guides({op:"guideTarget",targetId:child.id}).ok).toBe(false);
  expect(guides({...add,token:guides().token}).count).toBe(1);
  expect(child.guides).toHaveLength(0);
});
