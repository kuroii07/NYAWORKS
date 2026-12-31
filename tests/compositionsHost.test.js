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

it("lists direct uses without following the return trail and checks each jump against the current selection",()=>{
  const {run,child,comp,project,a,b,undo}=fixture();
  b.selected=false;
  run("childComp");
  project.selection=[child,comp];
  const review=run("compUsage");
  expect(validCompResult(review)).toBe(true);
  expect(review.rows.map(row=>row.options.length)).toEqual([2,0]);
  expect(run("compUsage",{op:"selection"}).selection).toBe(review.selection);
  const visit={op:"visit",selection:review.selection,childId:child.id,...review.rows[0].options[1]};
  project.selection=[child];
  expect(run("compUsage",visit).reason).toBe("stale");
  project.selection=[child,comp];
  expect(run("compUsage",{...visit,index:1}).reason).toBe("stale");
  expect(project.activeItem).toBe(child);
  expect(run("compUsage",visit).ok).toBe(true);
  expect([project.activeItem===comp,a.selected,b.selected]).toEqual([true,false,true]);
  project.selection=[];project.activeItem=null;
  expect(run("compUsage").rows).toEqual([]);
  expect(undo).toEqual([]);
});
it("selects renamed instances by source and skips namesakes and locked layers",()=>{
  const {run,a,b,child,undo}=fixture();
  b.selected=false;b.locked=true;
  expect(run("sameSourceLayers")).toMatchObject({count:1,skipped:1});
  expect(b.selected).toBe(false);
  b.locked=false;b.name=a.name;b.source={id:500,name:child.name};
  expect(run("sameSourceLayers").count).toBe(1);
  b.name="Other name";b.source=child;
  expect(run("sameSourceLayers").count).toBe(2);
  expect(b.selected).toBe(true);
  a.selected=b.selected=false;
  expect(run("sameSourceLayers").reason).toBe("selectSource");
  expect(undo).toEqual([]);
});
it("includes the last selected frame, handles subframes, clamps handles and rejects bad input",()=>{
  const {run,comp,undo}=fixture();
  expect(run("workFromKeys").reason).toBe("selectKeys");
  const prop=t=>({propertyType:1,selectedKeys:[1],keyTime:()=>t});
  comp.selectedProperties=[prop(1.001)];
  expect(run("workFromKeys").ok).toBe(true);
  expect(comp.workAreaStart).toBeCloseTo(1);
  expect(comp.workAreaDuration).toBeCloseTo(.04);
  expect(run("workFromKeys").count).toBe(0);
  comp.selectedProperties.push(prop(2));
  expect(run("workFromKeys",{op:"padding",before:2,after:3}).ok).toBe(true);
  expect(comp.workAreaStart).toBeCloseTo(.92);
  expect(comp.workAreaDuration).toBeCloseTo(1.24);
  expect(run("workFromKeys",{op:"padding",before:100,after:200}).ok).toBe(true);
  expect([comp.workAreaStart,comp.workAreaDuration,comp.time,comp.duration]).toEqual([0,4,.4,4]);
  expect(run("workFromKeys",{op:"padding",before:-1,after:0}).ok).toBe(false);
  comp.selectedProperties=[prop(4)];
  expect(run("workFromKeys").reason).toBe("outside");
  expect(undo).toEqual([1,0,1,0,1,0]);
});

function trimFixture(){
  const state=fixture(),{comp,a,b,run}=state;
  Object.assign(comp,{duration:10,workAreaStart:2,workAreaDuration:3,time:3,displayStartTime:10,usedIn:[{}]});
  Object.assign(a,{inPoint:2,outPoint:8});Object.assign(b,{inPoint:8,outPoint:10,selected:false,locked:true});
  for(const l of [a,b]){
    let start=l.startTime;
    Object.defineProperty(l,"startTime",{get:()=>start,set:v=>{
      if(l.locked || (l.fail && v<0))throw Error("blocked");
      l.inPoint+=v-start;l.outPoint+=v-start;start=v;
    }});
  }
  return {...state,trim:r=>run(r.tool,{op:"trim",token:r.token})};
}
it("shifts the source by the work area start, with one undo group and no layer deletion",()=>{
  const {comp,a,b,run,trim,undo}=trimFixture();
  const r=run("trimWorkArea");
  expect(validCompResult(r)).toBe(true);
  expect(validCompResult({...r,end:50})).toBe(false);
  expect(r).toMatchObject({start:50,end:125,total:250,parents:1,affected:[{outside:false},{outside:true}]});
  expect(undo).toEqual([]);
  expect(trim(r).count).toBe(1);
  expect([comp.duration,comp.workAreaStart,comp.workAreaDuration,comp.time,comp.displayStartTime]).toEqual([3,0,3,1,10]);
  expect(a.startTime).toBeCloseTo(-1.8);expect(a.inPoint).toBeCloseTo(0);
  expect(b.inPoint).toBeCloseTo(6);expect(b.locked).toBe(true);
  expect(trim(r).reason).toBe("stale");
  expect(trim(run("trimWorkArea")).count).toBe(0);
  expect(undo).toEqual([1,0]);
});
it("retains the head and uses the latest exclusive out point, including extensions",()=>{
  const {comp,a,b,run,trim,undo}=trimFixture();
  const r=run("endToLayers");
  expect(r.affected).toEqual([{name:b.name,index:2,outside:true}]);
  comp.time=9;
  expect(trim(r).count).toBe(1);
  expect(comp.time).toBeCloseTo(7.96);
  expect([comp.duration,a.inPoint,b.inPoint,comp.workAreaStart]).toEqual([8,2,8,2]);
  b.selected=true;b.outPoint=10.001;
  expect(trim(run("endToLayers")).count).toBe(1);
  expect(comp.duration).toBeCloseTo(10.04);
  expect(undo).toEqual([1,0,1,0]);
});
it("keeps an idle preview when selection is empty and rejects stale or cross-tool requests",()=>{
  const {project,comp,run,trim,a,b,undo}=trimFixture();
  const stamp=()=>run("endToLayers",{op:"selection"}).selection;
  const r=run("endToLayers");
  expect(stamp()).toBe(r.selection);
  a.selected=false;expect(stamp()).not.toBe(r.selection);
  expect(trim(r).reason).toBe("stale");expect(run("endToLayers").blocked).toBe("selectLayers");
  const work=run("trimWorkArea");
  expect(trim({...work,tool:"endToLayers"}).reason).toBe("stale");
  b.inPoint=4;expect(trim(work).reason).toBe("stale");
  const fresh=run("trimWorkArea");comp.workAreaDuration=2;expect(trim(fresh).reason).toBe("stale");
  const before=run("trimWorkArea");project.activeItem=null;
  expect(trim(before).reason).toBe("stale");expect(run("trimWorkArea").blocked).toBe("noComp");
  expect(undo).toEqual([]);
});
it("restores moved layers, locks and the range after a later layer refuses to move",()=>{
  const {comp,a,b,run,trim,undo}=trimFixture();
  b.fail=true;expect(trim(run("trimWorkArea")).reason).toBe("failed");
  expect([comp.duration,comp.workAreaStart,comp.workAreaDuration,b.locked]).toEqual([10,2,3,true]);
  expect(a.startTime).toBeCloseTo(.2);expect(undo).toEqual([1,0]);
});
it("retimes markers, excludes the end boundary and guards protected regions",()=>{
  const {comp,run,trim,undo}=trimFixture();
  const keys=[1,2,4,5].map(time=>({time,value:{protectedRegion:false,duration:0}}));
  comp.markerProperty={get numKeys(){return keys.length;},keyTime:i=>keys[i-1].time,keyValue:i=>keys[i-1].value,
    removeKey:i=>keys.splice(i-1,1),setValueAtTime:(time,value)=>keys.push({time,value})};
  keys[0].value.protectedRegion=true;expect(run("trimWorkArea").blocked).toBe("protectedTrim");
  keys[0].value.protectedRegion=false;
  const r=run("trimWorkArea");expect(r.removed).toBe(2);expect(trim(r).ok).toBe(true);
  expect(keys.map(k=>k.time)).toEqual([0,2]);expect(undo).toEqual([1,0]);
});

function optionsFixture(){
  const state=fixture(),{comp,child,run,project}=state;
  for(const c of [comp,child])Object.assign(c,{displayStartFrame:0,bgColor:[0,0,0],motionBlur:false,frameBlending:false,
    shutterAngle:180,shutterPhase:-90,preserveNestedFrameRate:false,preserveNestedResolution:false});
  child.motionBlur=true;child.shutterAngle=90;
  project.selection=[comp,child];
  const patch=(review,changes)=>run("compOptions",{op:"options",token:review.token,changes});
  return {...state,patch};
}
it("applies a sparse batch once, skips unchanged items and renews the preview",()=>{
  const {comp,child,undo,run,patch}=optionsFixture();
  const r=run("compSize");
  expect(validCompResult(r)).toBe(true);
  expect(undo).toEqual([]);
  const update=patch(r,{motionBlur:true});
  expect(update.count).toBe(1);
  expect(update.next.rows.map(row=>row.options.motionBlur)).toEqual([true,true]);
  expect([comp.shutterAngle,child.shutterAngle]).toEqual([180,90]);
  expect(patch(r,{motionBlur:false}).reason).toBe("stale");
  expect(patch(update.next,{motionBlur:true}).reason).toBe("same");
  expect(undo).toEqual([1,0]);
});
it("rejects bad values, unknown fields and nested writes before the first edit",()=>{
  const {run,patch,undo}=optionsFixture();
  const r=run("compOptions");
  for(const bad of [{},{width:100},{motionBlur:1},{shutterAngle:720.1},{shutterPhase:-361},{bgColor:[1,0]},{bgColor:[1,0,2]}]){
    expect(patch(r,bad).reason).toBe("invalid");
  }
  expect(run("compOptions",{op:"options",token:r.token,sync:true,changes:{motionBlur:true}}).reason).toBe("invalid");
  expect(undo).toEqual([]);
});
it("rejects changed values and same-count replacements",()=>{
  const {run,patch,project,comp,child,undo}=optionsFixture();
  project.selection=[comp];
  const r=run("compOptions");
  comp.shutterPhase=0;
  expect(patch(r,{frameBlending:true}).reason).toBe("stale");
  const s=run("compOptions");project.selection=[child];
  expect(patch(s,{frameBlending:true}).reason).toBe("stale");
  expect(undo).toEqual([]);
});
it("restores all previous settings if a later write fails",()=>{
  const {run,patch,comp,child,undo}=optionsFixture();
  Object.defineProperty(child,"shutterPhase",{get:()=>-90,set(){throw Error("blocked");}});
  expect(patch(run("compOptions"),{bgColor:[1,1,1],shutterPhase:0}).reason).toBe("failed");
  expect(comp.shutterPhase).toBe(-90);
  expect([comp.bgColor,child.bgColor]).toEqual([[0,0,0],[0,0,0]]);
  expect(undo).toEqual([1,0]);
});

it("preserves a shared descendant when AE propagates composition switches",()=>{
  const {run,patch,project,comp,child}=optionsFixture();
  const deep=Object.assign(new comp.constructor(),{id:94,numLayers:0,motionBlur:false});
  child.numLayers=1;child.layer=()=>({source:deep});
  function propagate(c,nested,initial){
    let value=initial;
    Object.defineProperty(c,"motionBlur",{get:()=>value,set:v=>{value=v;nested.motionBlur=v;}});
  }
  propagate(comp,child,false);propagate(child,deep,false);
  project.selection=[comp];
  expect(patch(run("compOptions"),{motionBlur:true}).count).toBe(1);
  expect([comp.motionBlur,child.motionBlur,deep.motionBlur]).toEqual([true,false,false]);
  project.selection=[child,comp];
  expect(patch(run("compOptions"),{motionBlur:true}).count).toBe(1);
  expect([comp.motionBlur,child.motionBlur,deep.motionBlur]).toEqual([true,true,false]);
});

it("resets only nonzero starts and applies absolute frame numbers at mixed rates",()=>{
  const {run,comp,child,patch,undo,a}=optionsFixture();
  comp.frameDuration=1001/24000;child.displayStartFrame=125;
  const timing=()=>[a.startTime,a.inPoint,a.outPoint,...[comp,child].flatMap(c=>[c.time,c.workAreaStart,c.workAreaDuration,c.duration,c.frameDuration])];
  const before=timing();
  const r=run("compOptions");
  expect(r.rows.map(x=>x.options.displayStartFrame)).toEqual([0,125]);
  const reset=patch(r,{displayStartFrame:0});
  expect(reset.count).toBe(1);
  expect(patch(reset.next,{displayStartFrame:0}).reason).toBe("same");
  const custom=patch(reset.next,{displayStartFrame:1001});
  expect(custom.next.rows.map(x=>x.options.displayStartFrame)).toEqual([1001,1001]);
  expect(patch(custom.next,{displayStartFrame:-12}).count).toBe(2);
  expect([comp.displayStartFrame,child.displayStartFrame]).toEqual([-12,-12]);
  expect(timing()).toEqual(before);
  expect(undo).toEqual([1,0,1,0,1,0]);
});
it("preflights the entire frame range and detects changes to a reviewed start",()=>{
  const {run,comp,child,patch,undo}=optionsFixture();
  comp.frameDuration=1/30;child.frameDuration=1/25;
  const r=run("compOptions");
  for(const displayStartFrame of [true,null,1.5,"12",-270001,2158476,1e20]){
    expect(patch(r,{shutterPhase:0,displayStartFrame}).reason).toBe("invalid");
  }
  child.displayStartFrame=40;
  expect(patch(r,{displayStartFrame:0}).reason).toBe("stale");
  expect(comp.shutterPhase).toBe(-90);
  expect(undo).toEqual([]);
  expect(patch(run("compOptions"),{displayStartFrame:-270000}).count).toBe(2);
});
it("keeps existing options available when start frames are unsupported",()=>{
  const {run,patch,child,undo}=optionsFixture();
  delete child.displayStartFrame;
  const r=run("compOptions");
  expect(validCompResult(r)).toBe(true);
  expect(patch(r,{displayStartFrame:5}).reason).toBe("failed");
  expect(undo).toEqual([]);
  expect(patch(r,{shutterPhase:0}).count).toBe(2);
});
it("restores earlier frames and colors after a silent host write failure",()=>{
  const {run,patch,comp,child,undo}=optionsFixture();
  comp.displayStartFrame=123;
  Object.defineProperty(child,"displayStartFrame",{get:()=>42,set(){}});
  expect(patch(run("compOptions"),{bgColor:[1,1,1],displayStartFrame:0}).reason).toBe("failed");
  expect(comp.displayStartFrame).toBe(123);
  expect([comp.bgColor,child.bgColor]).toEqual([[0,0,0],[0,0,0]]);
  expect(undo).toEqual([1,0]);
});

function matchFixture(){
  const state=optionsFixture(),{comp,child,run}=state;
  for(const c of [comp,child])Object.defineProperty(c,"frameRate",{get(){return 1/this.frameDuration;},set(v){this.frameDuration=1/v;}});
  child.bgColor=[.1,.2,.3];child.displayStartFrame=1001;
  const send=(fields,overrides={},r=run("compOptions"))=>run("compOptions",{op:"match",token:r.token,source:child.id,targets:[comp.id],fields,...overrides});
  return {...state,send};
}
it("matches only requested settings and keeps the reviewed source and layer layout intact",()=>{
  const {send,comp,child,undo,a}=matchFixture();
  const before=[comp.width,comp.height,comp.duration,comp.shutterAngle,comp.displayStartFrame,a.startTime,a.inPoint,a.outPoint];
  const update=send(["rate","bgColor"]);
  expect(update.count).toBe(1);
  expect(validCompResult(update)).toBe(true);
  expect(comp.frameRate).toBeCloseTo(30);
  expect(comp.bgColor).toEqual([.1,.2,.3]);
  expect([comp.width,comp.height,comp.duration,comp.shutterAngle,comp.displayStartFrame,a.startTime,a.inPoint,a.outPoint]).toEqual(before);
  expect(send(["rate","bgColor"]).reason).toBe("same");
  expect(child.displayStartFrame).toBe(1001);
  expect(undo).toEqual([1,0]);
});
it("matches dimensions, rate, duration, start and switches in one undo group",()=>{
  const {send,comp,child,undo}=matchFixture();
  expect(send(["sizeTab","duration","rate","motionBlur","displayStartFrame","shutterPhase"]).count).toBe(1);
  expect([comp.width,comp.height,comp.duration,comp.motionBlur,comp.displayStartFrame]).toEqual([1280,720,6,true,1001]);
  expect(child.duration).toBe(6);
  expect(undo).toEqual([1,0]);
});
it("rejects foreign IDs, source writes, duplicates, raw values and stale source edits",()=>{
  const {send,comp,child,undo,run}=matchFixture();
  for(const bad of [{targets:[]},{targets:[child.id]},{targets:[comp.id,comp.id]},{targets:[999]},{source:999},{changes:{}},{sync:true}]){
    expect(send(["bgColor"],bad).reason).toBe("invalid");
  }
  for(const fields of [[],["rate","rate"],["layers"],["constructor"],["__proto__"],[false]])expect(send(fields).reason).toBe("invalid");
  const r=run("compOptions");child.width++;
  expect(send(["sizeTab"],{},r).reason).toBe("stale");
  expect(undo).toEqual([]);
});
it("restores size, rate, range, display and color after rejection of a later field",()=>{
  const {send,comp,undo}=matchFixture();
  const values=()=>[comp.width,comp.height,comp.duration,comp.frameDuration,comp.displayStartFrame,comp.workAreaStart,comp.workAreaDuration,comp.time,comp.bgColor];
  const old=values();
  Object.defineProperty(comp,"motionBlur",{get:()=>false,set(){throw Error("write rejected");}});
  expect(send(["sizeTab","rate","duration","displayStartFrame","bgColor","motionBlur"]).reason).toBe("failed");
  expect(values()).toEqual(old);
  expect(undo).toEqual([1,0]);
});
it("excludes unchecked targets even when several comps share a name",()=>{
  const {send,project,items,child,comp}=matchFixture();
  const other=Object.assign(new comp.constructor(),{...child,id:123,bgColor:[0,0,0],usedIn:[]});
  items.push(other);project.selection=[child,other,comp];
  expect(send(["bgColor"]).count).toBe(1);
  expect(other.bgColor).toEqual([0,0,0]);
  expect(send(["bgColor"],{targets:[other.id,comp.id]}).count).toBe(1);
  expect(other.bgColor).toEqual(child.bgColor);
});
it("rejects a subframe result before changing any dimension",()=>{
  const {send,child,undo,comp}=matchFixture();
  child.frameDuration=1/99;child.duration=1/99;
  expect(send(["sizeTab","duration"]).reason).toBe("range");
  expect(comp.width).toBe(1920);
  expect(undo).toEqual([]);
});

it("avoids rewriting a one-frame work area after the host has clamped its start",()=>{
  const {send,child,comp}=matchFixture();
  child.duration=2;
  let start=3,span=1;
  Object.defineProperties(comp,{
    workAreaStart:{get:()=>start,set:v=>{span+=start-v;start=v;}},
    workAreaDuration:{get:()=>span,set:v=>{
      if(Math.abs(start-1.96)<.00001)throw Error("AE rejected redundant final frame duration");
      span=v;
    }}
  });
  expect(send(["duration"]).count).toBe(1);
  expect(comp.duration).toBe(2);
  expect(start).toBeCloseTo(1.96);
  expect(span).toBeCloseTo(.04);
});
