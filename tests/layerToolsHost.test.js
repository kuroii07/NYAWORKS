import {installShapeFixture} from "./connectionFixture";
import {installMirrorFixture} from "./mirrorFixture";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe,expect,it,vi } from "vitest";
import { coreActionRegistry } from "../src/actions/registry";
import { createActionRunner } from "../src/actions/runner";
import { createCepHostExecutor } from "../src/actions/executors";
import { layerTools,layerToolId,toolGroups,isKeyTool,isMotion,isExpression } from "../src/actions/definitions/layerTools";
import { offsetPlan } from "../src/layers/offset";
import { isToolReview } from "../src/actions/layerTools";
import {isExpressionUtility} from "../src/expressions/types";
import {expressionHost} from "./fixtures/expressionHost";
const source=readFileSync("public/host/index.jsx","utf8");
function animationFixture() {
  class CompItem {}
  class KeyframeEase { constructor(speed,influence){this.speed=speed;this.influence=influence;} }
  const comp=Object.assign(new CompItem(),{id:11,name:"Intro",time:2,duration:10,frameDuration:.04,selectedLayers:[]});
  const PropertyType={PROPERTY:1,NAMED_GROUP:2,INDEXED_GROUP:3},KeyframeInterpolationType={LINEAR:1,BEZIER:2,HOLD:3};
  const undo=[], $={global:{JSON}},app={project:{activeItem:comp},executeCommand:id=>undo.push(id),beginUndoGroup:()=>undo.push(1),endUndoGroup:()=>undo.push(0)};
  runInNewContext(source,{$,app,CompItem,PropertyType,KeyframeInterpolationType,KeyframeEase});
  function layer(index,frames) {
    const data=frames.map(t=>({t:t/25,v:t*5,sel:true}));
    const p={matchName:"ADBE Opacity",propertyType:1,name:"Opacity",data,
      propertyGroup:()=>({matchName:"ADBE Transform Group"}),
      get numKeys(){return data.length;},
      get selectedKeys(){return data.flatMap((x,i)=>x.sel?[i+1]:[]);},
      keyTime:k=>data[k-1].t,keyValue:k=>data[k-1].v,
      keyInInterpolationType:()=>2,keyOutInterpolationType:()=>2,
      keyInTemporalEase:k=>data[k-1].inEase||[new KeyframeEase(25,42)],
      keyOutTemporalEase:k=>data[k-1].outEase||[new KeyframeEase(12,61)],
      keyTemporalAutoBezier:()=>false,keyTemporalContinuous:()=>false,
      setTemporalAutoBezierAtKey(){},setTemporalContinuousAtKey(){},setInterpolationTypeAtKey(){},
      setTemporalEaseAtKey(k,a,b){Object.assign(data[k-1],{inEase:a,outEase:b});},
      setValueAtKey(k,v){data[k-1].v=v;},
      removeKey:k=>data.splice(k-1,1),
      setValueAtTime(t,v){data.push({t,v,sel:false});data.sort((a,b)=>a.t-b.t);},
      nearestKeyIndex:t=>data.findIndex(x=>x.t===t)+1,
      setSelectedAtKey(k,v){data[k-1].sel=v;}
    };
    return {index,name:"Layer "+index,selectedProperties:[p],p,inPoint:0,outPoint:10,numProperties:1,property:n=>n===1?p:{property:()=>p}};
  }
  const layers=[layer(1,[0,8]),layer(3,[4,12]),layer(5,[]),layer(7,[])];
  comp.selectedLayers=[layers[1],layers[0]];
  const host=$.global.NYAWORKS;
  const call=(...args)=>JSON.parse(host.runLayerTool(...args));
  const frames=l=>l.p.data.map(k=>Math.round(k.t*25));
  return {comp,host,call,layers,frames,undo};
}

function positions(layer,start){
  const p=layer.p;
  const tin=start.length===3?[-5,4,1]:[-5,4],tout=start.length===3?[6,-3,-1]:[6,-3];
  Object.assign(p,{
    matchName:"ADBE Position",name:"Position",isSpatial:true,value:start,
    keyRoving:()=>false,keyInSpatialTangent:()=>tin,keyOutSpatialTangent:()=>tout,
    keySpatialAutoBezier:()=>false,keySpatialContinuous:()=>false,
    setSpatialAutoBezierAtKey(){},setSpatialContinuousAtKey(){},setSpatialTangentsAtKey:vi.fn(),
    setValue:vi.fn(),valueAtTime:vi.fn(()=>start)
  });
  return p;
}
function propertyTree(layer,prop,rootName="ADBE Effect Parade",rootIndex=2,childIndex=1){
  const root={matchName:rootName,propertyIndex:rootIndex,propertyGroup:()=>layer,
    property:index=>index===childIndex?prop:null};
  prop.propertyIndex=childIndex;prop.propertyGroup=()=>root;
  layer.property=index=>index===rootIndex?root:null;
  return root;
}

describe("paste timing",()=>{
  function timingFixture(){
    const fixture=animationFixture(),[a,b,c]=fixture.layers;
    for(const [l,times] of [[a,[7,12,27]],[b,[30,40,50]],[c,[10,20,50]]])
      l.p.data.splice(0,l.p.data.length,...times.map((f,i)=>({t:f/25,v:10*i,sel:true})));
    fixture.comp.selectedLayers=[a];
    const copy=fixture.call("copyKeys");
    fixture.comp.selectedLayers=[b,c];
    return {...fixture,a,b,c,copy,paste:()=>fixture.call("copyKeys","rhythm")};
  }
  it("fits one source to each target span, including 3D position, preserving values and handles",()=>{
    const {a,b,c,frames,undo,paste,copy,call}=timingFixture();
    expect(copy.rhythm.map(Math.round)).toEqual([0,5,20]);
    expect(call("copyKeys","status").rhythm).toEqual(copy.rhythm);
    const p=positions(c,[0,0,0]);
    p.data.forEach((k,i)=>k.v=[i,30,20]);
    p.data[1].t=30/25;
    p.data.push({t:3,v:[0,0,0],sel:false});
    expect(paste()).toMatchObject({ok:true,count:6,layers:2});
    expect(frames(a)).toEqual([7,12,27]);
    expect(frames(b)).toEqual([30,35,50]);
    expect(frames(c)).toEqual([10,20,50,75]);
    expect(p.keyValue(2)).toEqual([1,30,20]);
    expect(p.keyOutTemporalEase(2)[0].influence).toBe(61);
    expect(p.setSpatialTangentsAtKey).toHaveBeenCalledTimes(3);
    expect(p.selectedKeys).toEqual([1,2,3]);
    expect([b.selected,c.selected,b.p.selected,c.p.selected]).toEqual([true,true,true,true]);
    expect(paste()).toMatchObject({ok:true,count:0});
    expect(undo).toEqual([1,0]);
  });
  it("preserves fractional frames and only counts changed tracks",()=>{
    const {b,frames,paste}=timingFixture();
    b.p.data[2].t=52/25;
    expect(paste()).toMatchObject({ok:true,count:3,layers:1});
    expect(b.p.keyTime(2)*25).toBeCloseTo(35.5);
    expect(frames(b)[2]).toBe(52);
  });
  it("checks every target before writing and never chooses an ambiguous source",()=>{
    const {b,c,comp,call,paste,undo,frames}=timingFixture();
    c.p.data[1].sel=false;expect(paste().reason).toBe("keysGap");
    c.p.data[1].sel=true;c.p.data[2].sel=false;expect(paste().reason).toBe("keysRhythmCount");
    expect(frames(b)).toEqual([30,40,50]);
    c.p.data[2].sel=true;
    call("copyKeys");expect(paste().reason).toBe("keysRhythmSource");
    comp.selectedLayers=[b];b.p.data.pop();call("copyKeys");
    expect(paste().reason).toBe("keysRhythmSource");
    call("copyKeys","clear");expect(paste().reason).toBe("keysClipboard");
    expect(undo).toEqual([]);
  });
  it("restores earlier targets after a later write fails",()=>{
    const {b,c,paste,frames,undo}=timingFixture();
    c.p.data[1].t=30/25;
    const write=c.p.setValueAtTime;
    c.p.setValueAtTime=(t,v)=>{if(Math.abs(t-.8)<1e-6)throw Error("write");write(t,v);};
    expect(paste().reason).toBe("keysRestored");
    expect(frames(b)).toEqual([30,40,50]);expect(frames(c)).toEqual([10,30,50]);
    expect(undo).toEqual([1,0]);
  });
});

describe("animation keys",()=>{
  it.each(["ADBE Position","ADBE Scale","ADBE Anchor Point"])("edits mixed %s keys in a single undo step in either layer order",match=>{
    for(const first3D of [true,false]) for(const [op,args,xy,xyz] of [
      [0,[5,-2,20],[15,18],[15,18,50]],
      [1,[2,3,4],[20,60],[20,60,120]],
      [2,[25,35,45],[25,35],[25,35,45]]
    ]){
      const {call,layers:[a,b],undo}=animationFixture();
      const [flat,deep]=first3D?[b,a]:[a,b];
      for(const l of [flat,deep]){
        l.threeDLayer=l===deep;l.p.matchName=match;
        l.p.data.forEach(k=>k.v=l===deep?[10,20,30]:[10,20]);
      }
      const review=call("valueKeys"),kind=review.rows[0].kind;
      expect(new Set(review.rows.map(r=>r.kind)).size).toBe(1);
      expect(call("valueKeys",review.token,[kind,op,1,2]).reason).toBe("invalid-selection");
      expect(call("valueKeys",review.token,[kind,op,...args])).toMatchObject({count:4,layers:2});
      expect(flat.p.keyValue(1)).toEqual(xy);expect(deep.p.keyValue(2)).toEqual(xyz);
      expect(undo).toEqual([1,0]);
    }
  });
  it("does not write 2D keys on a Z-only change and preserves hidden components",()=>{
    const {call,layers:[a,b]}=animationFixture();
    a.threeDLayer=false;b.threeDLayer=true;
    for(const l of [a,b]){l.p.matchName="ADBE Scale";l.p.data.forEach(k=>k.v=[70,80,100]);}
    a.p.setValueAtKey=vi.fn(a.p.setValueAtKey);
    const r=call("valueKeys");
    expect(r.rows.map(x=>x.dimensions)).toEqual([2,2,3,3]);
    expect(call("valueKeys",r.token,[1,0,0,0,25])).toMatchObject({count:2,layers:1});
    expect(a.p.setValueAtKey).not.toHaveBeenCalled();
    expect(call("valueKeys",call("valueKeys").token,[1,0,5,5,5]).count).toBe(4);
    expect(a.p.keyValue(1)).toEqual([75,85,100]);expect(b.p.keyValue(1)).toEqual([75,85,130]);
    const stale=call("valueKeys");a.threeDLayer=true;
    expect(call("valueKeys",stale.token,[1,0,1,1,1]).reason).toBe("stale");
  });
  it("keeps unrelated 2D and 3D vectors separate and rolls back a mixed transform edit",()=>{
    const {call,layers:[a,b]}=animationFixture();
    a.p.matchName=b.p.matchName="Effect Point";
    a.p.data.forEach(k=>k.v=[10,20]);b.p.data.forEach(k=>k.v=[10,20,30]);
    const r=call("valueKeys");
    expect(r.rows[0].kind).not.toBe(r.rows[2].kind);
    a.p.matchName=b.p.matchName="ADBE Position";
    const write=b.p.setValueAtKey;
    b.p.setValueAtKey=(k,v)=>{if(v[2]===31)throw Error("write");write(k,v);};
    expect(call("valueKeys",call("valueKeys").token,[0,0,1,1,1]).reason).toBe("valueRestored");
    expect(a.p.keyValue(1)).toEqual([10,20]);expect(b.p.keyValue(1)).toEqual([10,20,30]);
  });
  it("edits noncontiguous position keys in place without touching opacity or the middle key",()=>{
    const {call,comp,layers:[a,b],frames,undo}=animationFixture();
    const p=positions(a,[0,0]);
    p.data[0].v=[100,200];p.data[1].v=[200,300];
    p.data.splice(1,0,{t:.16,v:[11,22],sel:false});
    comp.displayStartFrame=10;
    const r=call("valueKeys");
    expect(isToolReview(r)).toBe(true);
    expect(r.rows[1]).toMatchObject({kind:0,frame:18,values:[200,300]});
    expect(undo).toEqual([]);
    expect(call("valueKeys",r.token,[0,0,20,-30])).toMatchObject({ok:true,count:2,layers:1});
    expect(p.data.map(k=>k.v)).toEqual([[120,170],[11,22],[220,270]]);
    expect(frames(a)).toEqual([0,4,8]);
    expect(p.selectedKeys).toEqual([1,3]);
    expect(p.keyOutTemporalEase(3)[0]).toMatchObject({speed:12,influence:61});
    expect(b.p.data.map(k=>k.v)).toEqual([20,60]);
    expect(call("valueKeys",r.token,[0,0,1,1]).reason).toBe("stale");
    expect(undo).toEqual([1,0]);
  });
  it("multiplies scale independently and sets rotation on a mixed layer",()=>{
    const {call,comp,layers:[a,b]}=animationFixture();
    comp.selectedLayers=[a];a.p.matchName="ADBE Scale";b.p.matchName="ADBE Rotate Z";
    a.p.data.forEach(k=>k.v=[100,80]);
    a.selectedProperties.push(b.p);
    a.property=()=>({property:name=>name===a.p.matchName?a.p:b.p});
    expect(call("valueKeys",call("valueKeys").token,[1,1,1.25,0.5]).count).toBe(2);
    expect(a.p.keyValue(2)).toEqual([125,40]);
    expect(b.p.keyValue(1)).toBe(20);
    expect(call("valueKeys",call("valueKeys").token,[2,2,-15]).count).toBe(2);
    expect(b.p.data.map(k=>k.v)).toEqual([-15,-15]);
  });
  it("blocks malformed inputs, unselected properties and overflows before opening Undo",()=>{
    const {call,layers:[a,b],undo}=animationFixture();
    const r=call("valueKeys");
    for(const spec of [null,[3,0],[3,0,NaN],[3,2,1,2],[3,3,1],[3,"1",2],[2,1,2],[3,0,41],[3,0,-1],[3,1,Infinity]]){
      expect(call("valueKeys",r.token,spec).ok).toBe(false);
    }
    expect(call("valueKeys",r.token,[3,0,0]).count).toBe(0);
    expect(a.p.keyValue(1)).toBe(0);expect(b.p.keyValue(2)).toBe(60);
    expect(undo).toEqual([]);
  });
  it("rejects stale frames, values, selection, expressions and locked layers while retaining 3D support",()=>{
    for(const change of [l=>l.p.data[0].t+=.01,l=>l.p.data[0].v++,l=>l.p.data[0].sel=false,
      l=>l.p.expression="value",l=>l.locked=true]){
      const {call,layers:[a],undo}=animationFixture(),r=call("valueKeys");
      change(a);
      expect(call("valueKeys",r.token,[3,1,0.5]).ok).toBe(false);
      expect(undo).toEqual([]);
    }
    const {call,layers:[a]}=animationFixture();a.threeDLayer=true;
    const r=call("valueKeys");
    expect(call("valueKeys",r.token,[3,0,0.5]).ok).toBe(true);
  });
  it("recovers earlier writes when the host fails midway through a batch",()=>{
    const {call,layers:[a,b],undo}=animationFixture(),r=call("valueKeys");
    const write=b.p.setValueAtKey;
    b.p.setValueAtKey=(k,v)=>{if(v===25)throw Error("write");write(k,v);};
    expect(call("valueKeys",r.token,[3,0,5]).reason).toBe("valueRestored");
    expect(a.p.data.map(k=>k.v)).toEqual([0,40]);
    expect(b.p.data.map(k=>k.v)).toEqual([20,60]);
    expect(undo).toEqual([1,0]);
  });
  it("rejects retired timing tools without altering the selection",()=>{
    const {call,layers:[a,b],frames,undo}=animationFixture();
    for(const key of ["scaleKeys","alignEndKeys"]) expect(call(key).ok).toBe(false);
    expect(frames(a)).toEqual([0,8]);
    expect(frames(b)).toEqual([4,12]);
    expect(undo).toEqual([]);
  });
  it("pastes one source at each in point, keeping all property offsets",()=>{
    const {call,comp,layers:[a,b,c,d],frames,undo}=animationFixture();
    const aux=animationFixture().layers;
    for(const l of [a,c,d]){
      const r=aux[[a,c,d].indexOf(l)===0?1:l===c?2:3].p;
      r.matchName="ADBE Rotate Z";
      l.selectedProperties.push(r);
      l.property=()=>({property:name=>name===r.matchName?r:l.p});
    }
    comp.selectedLayers=[a];call("copyKeys");
    c.inPoint=15/25;d.inPoint=40/25;comp.selectedLayers=[d,c];
    expect(call("pasteInKeys")).toMatchObject({ok:true,count:8,layers:2});
    expect(frames(c)).toEqual([15,23]);expect(frames(d)).toEqual([40,48]);
    expect(frames(aux[2])).toEqual([19,27]);expect(frames(aux[3])).toEqual([44,52]);
    expect(undo).toEqual([1,0]);
  });
  it("preflights every target before inserting at layer starts",()=>{
    const {call,comp,layers:[a,b,c,d],frames,undo}=animationFixture();
    call("copyKeys");comp.selectedLayers=[c,d];
    expect(call("pasteInKeys").reason).toBe("keysSingleSource");
    a.p.data[1].t=6/25;comp.selectedLayers=[a];call("copyKeys");
    comp.selectedLayers=[c,d];c.inPoint=.6;d.inPoint=1.6;d.outPoint=46/25;
    expect(call("pasteInKeys").reason).toBe("keysRange");
    d.outPoint=10;d.threeDLayer=true;
    expect(call("pasteInKeys").ok).toBe(true);
    d.p.setValueAtTime(1.7,10);
    expect(call("pasteInKeys").reason).toBe("keysConflict");
    expect(undo).toEqual([1,0]);expect(c.p.numKeys).toBe(2);
    while(c.p.numKeys) c.p.removeKey(1);
    while(d.p.numKeys) d.p.removeKey(1);
    expect(call("pasteInKeys").count).toBe(4);
    expect(frames(c)).toEqual([15,21]);expect(frames(d)).toEqual([40,46]);
    expect(frames(a)).toEqual([0,6]);
  });
  it("translates the entire path at each playhead position without changing the clipboard",()=>{
    const {call,comp,layers:[a,b,c,d],frames,undo}=animationFixture();
    positions(a,[0,0]);a.p.data[0].v=[100,200];a.p.data[1].v=[180,155];
    a.p.data.splice(1,0,{t:.12,v:[127,251],sel:true});
    positions(c,[600,380]);positions(d,[-10,100]);positions(b,[5,10]);
    comp.selectedLayers=[a];
    expect(call("copyKeys").delta).toEqual([80,-45]);
    expect(call("copyKeys","status").delta).toEqual([80,-45]);
    comp.selectedLayers=[d,c];
    expect(call("pasteRelativeKeys")).toMatchObject({ok:true,count:6,layers:2});
    expect(frames(c)).toEqual([50,53,58]);
    expect(c.p.data.map(k=>k.v)).toEqual([[600,380],[627,431],[680,335]]);
    expect(d.p.data.map(k=>k.v)).toEqual([[-10,100],[17,151],[70,55]]);
    expect(c.p.setSpatialTangentsAtKey).toHaveBeenCalledWith(1,[-5,4],[6,-3]);
    expect(c.p.keyOutTemporalEase(1)[0]).toMatchObject({speed:12,influence:61});
    expect(call("pasteRelativeKeys").reason).toBe("keysConflict");
    expect(undo).toEqual([1,0]);
    comp.selectedLayers=[b];
    expect(call("pasteKeys").ok).toBe(true);
    expect(b.p.keyValue(3)).toEqual([100,200]);
    expect(b.p.keyValue(5)).toEqual([180,155]);
  });
  it("copies 3D spatial transforms and edits all three position components",()=>{
    const {call,comp,layers:[a,,c],frames}=animationFixture();
    comp.selectedLayers=[a];
    positions(a,[0,0,0]);a.threeDLayer=true;
    a.p.data[0].v=[100,200,20];a.p.data[1].v=[180,155,80];
    const firstReview=call("valueKeys");
    expect(firstReview.rows.every(row=>row.dimensions===3)).toBe(true);
    const review=call("valueKeys");
    expect(call("valueKeys",review.token,[review.rows[0].kind,0,10,-20,30]).count).toBe(2);
    expect(a.p.keyValue(1)).toEqual([110,180,50]);
    comp.selectedLayers=[a];call("copyKeys");
    positions(c,[5,6,7]);c.threeDLayer=true;comp.selectedLayers=[c];
    expect(call("pasteKeys")).toMatchObject({ok:true,count:2});
    expect(c.p.keyValue(1)).toEqual([110,180,50]);
    expect(frames(c)).toEqual([50,58]);
  });
  it("resolves and copies animated effect properties by their full property path",()=>{
    const {call,comp,layers:[a,,c]}=animationFixture();
    a.p.matchName=c.p.matchName="ADBE Slider Control-0001";
    a.p.name=c.p.name="Slider";propertyTree(a,a.p);propertyTree(c,c.p);
    a.threeDLayer=c.threeDLayer=true;
    comp.selectedLayers=[a];expect(call("copyKeys").count).toBe(2);
    comp.selectedLayers=[c];expect(call("pasteKeys")).toMatchObject({ok:true,count:2});
    expect(c.p.keyValue(1)).toBe(0);
    expect(c.p.keyValue(2)).toBe(40);
  });
  it("resolves named layer groups by match name even when no numeric index can address them",()=>{
    const {call,comp,layers:[a]}=animationFixture();
    comp.selectedLayers=[a];
    const root=propertyTree(a,a.p,"ADBE Transform Group",0);
    a.propertyType=root.propertyType=2;
    a.property=key=>key===root.matchName?root:null;
    root.property=key=>key===a.p.matchName?a.p:null;
    expect(call("valueKeys")).toMatchObject({ok:true,rows:[{kind:3},{kind:3}]});
  });
  it("separates duplicate slider instances and invalidates a preview if an identical selection changes path",()=>{
    const {call,comp,layers:[a,b]}=animationFixture();
    comp.selectedLayers=[a];a.selectedProperties=[a.p,b.p];
    const parade={propertyType:3,propertyIndex:2,matchName:"ADBE Effect Parade",propertyGroup:()=>a};
    a.property=()=>parade;
    const fx=a.selectedProperties.map((p,i)=>{
      const effect={propertyIndex:i+1,propertyGroup:()=>parade,matchName:"ADBE Slider Control",property:()=>p};
      Object.assign(p,{propertyIndex:1,propertyGroup:()=>effect,matchName:"ADBE Slider Control-0001",name:"Slider"});
      return effect;
    });
    parade.property=i=>fx[i-1];
    const review=call("valueKeys");
    expect(review.rows[0].kind).not.toBe(review.rows[2].kind);
    expect(review.rows[0].property).not.toBe(review.rows[2].property);
    expect(call("valueKeys",review.token,[review.rows[2].kind,0,3]).count).toBe(2);
    expect(a.p.keyValue(1)).toBe(0);expect(b.p.keyValue(1)).toBe(23);
    a.selectedProperties=[a.p];
    const next=call("valueKeys");
    fx.reverse();fx.forEach((effect,i)=>effect.propertyIndex=i+1);
    expect(call("valueKeys",next.token,[next.rows[0].kind,0,1]).reason).toBe("stale");
  });
  it("rejects mixed 2D and 3D value-only or easing-only transfers before writing",()=>{
    const {call,comp,layers:[a,b],undo}=animationFixture();
    comp.selectedLayers=[a];positions(a,[0,0,0]);a.p.propertyValueType=42;
    a.p.data.forEach(k=>k.v=[10,20,30]);
    expect(call("copyKeys").ok).toBe(true);
    comp.selectedLayers=[b];positions(b,[0,0]);b.p.propertyValueType=43;
    b.p.data.forEach(k=>k.v=[40,50]);
    for(const op of ["values","ease"])expect(call("copyKeys",op).reason).toBe("keysMismatch");
    expect(undo).toEqual([]);
  });
  it("reads and applies frame curves on 3D spatial position keys",()=>{
    const {call,comp,layers:[a]}=animationFixture();comp.selectedLayers=[a];
    positions(a,[0,0,0]);a.threeDLayer=true;
    a.p.data[0].v=[10,20,30];a.p.data[1].v=[50,80,120];
    const curveRead=call("curveKeys","read");
    expect(curveRead.ok).toBe(true);
    expect(call("curveKeys","apply",[.25,.5,.75,.5])).toMatchObject({ok:true,count:2});
    expect(a.p.keyOutTemporalEase(1)[0]).toMatchObject({influence:25});
  });
  it("requires position keys and a shared coordinate space, sampling animated targets before writing",()=>{
    const {call,comp,layers:[a,,c,d],undo}=animationFixture();
    comp.selectedLayers=[a];call("copyKeys");
    expect(call("pasteRelativeKeys").reason).toBe("keysPosition");
    positions(a,[0,0]);a.p.data[0].v=[1,2];a.p.data[1].v=[3,4];
    a.parent={id:13};a.p.data[1].sel=false;call("copyKeys");
    expect(call("pasteRelativeKeys").reason).toBe("keysPosition");
    a.p.data[1].sel=true;call("copyKeys");
    positions(c,[20,45]);positions(d,[300,400]);c.parent={id:13};d.parent={id:14};
    c.p.setValueAtTime(.8,[1,2]);c.p.value=[1,2];
    comp.selectedLayers=[c,d];
    expect(call("pasteRelativeKeys").reason).toBe("keysSpace");
    d.parent={id:13};d.p.dimensionsSeparated=true;
    expect(call("pasteRelativeKeys").ok).toBe(true);
    expect(c.p.valueAtTime).toHaveBeenCalledWith(2,true);
    expect(c.p.keyValue(2)).toEqual([20,45]);
  });
  it("reverses one clip at each last visible frame independently of the playhead",()=>{
    const {call,comp,layers:[a,,c,d],frames,undo}=animationFixture();
    a.p.data[1].t=6/25;
    comp.selectedLayers=[a];call("copyKeys");
    c.outPoint=80/25;d.outPoint=120/25;comp.time=9;
    comp.selectedLayers=[c,d];
    expect(call("pasteOutKeys")).toMatchObject({ok:true,count:4,layers:2});
    expect(frames(c)).toEqual([73,79]);expect(frames(d)).toEqual([113,119]);
    expect(c.p.data.map(k=>k.v)).toEqual([40,0]);
    expect(d.p.keyOutTemporalEase(1)[0]).toMatchObject({speed:-25,influence:42});
    expect(call("pasteOutKeys").reason).toBe("keysConflict");
    expect(undo).toEqual([1,0]);
  });
  it("keeps offsets between properties when reversing at a fractional or clipped out point",()=>{
    const {call,comp,layers:[a,,c,d],frames}=animationFixture();
    const aux=animationFixture().layers;
    for(const [l,r] of [[a,aux[1].p],[c,aux[2].p],[d,aux[3].p]]){
      r.matchName="ADBE Rotate Z";l.selectedProperties.push(r);
      l.property=()=>({property:name=>name===r.matchName?r:l.p});
    }
    comp.selectedLayers=[a];call("copyKeys");comp.selectedLayers=[c,d];
    c.outPoint=80.5/25;d.outPoint=11;
    expect(call("pasteOutKeys").count).toBe(8);
    expect(frames(c)).toEqual([72,80]);expect(frames(aux[2])).toEqual([68,76]);
    expect(frames(d)).toEqual([241,249]);expect(frames(aux[3])).toEqual([237,245]);
  });
  it("supports hold keyframes and rejects short targets before writing exits",()=>{
    const {call,comp,layers:[a,,c,d],undo}=animationFixture();
    call("copyKeys");comp.selectedLayers=[c,d];
    expect(call("pasteOutKeys").reason).toBe("keysSingleSource");
    a.p.keyOutInterpolationType=()=>3;comp.selectedLayers=[a];call("copyKeys");comp.selectedLayers=[c,d];
    expect(call("pasteOutKeys").ok).toBe(true);
    const next=animationFixture();
    next.comp.selectedLayers=[next.layers[0]];next.call("copyKeys");
    next.comp.selectedLayers=[next.layers[2],next.layers[3]];next.layers[3].inPoint=242/25;
    expect(next.call("pasteOutKeys").reason).toBe("keysRange");
    expect(next.layers[2].p.numKeys).toBe(0);expect(next.undo).toEqual([]);
  });
  it("rolls back translated values and selection on a later layer failure",()=>{
    const {call,comp,layers:[a,,c,d],undo}=animationFixture();
    positions(a,[0,0]);a.p.data[0].v=[1,2];a.p.data[1].v=[3,4];
    comp.selectedLayers=[a];call("copyKeys");
    positions(c,[8,9]);positions(d,[3,4]);comp.selectedLayers=[c,d];
    d.p.setSpatialTangentsAtKey.mockImplementationOnce(()=>{throw Error("tangent");});
    expect(call("pasteRelativeKeys").reason).toBe("keysPasteRestored");
    expect(c.p.numKeys+d.p.numKeys).toBe(0);
    expect(c.p.setValue).toHaveBeenCalledWith([8,9]);expect(d.p.setValue).toHaveBeenCalledWith([3,4]);
    expect(undo).toEqual([1,0]);
  });
  it.each(["pasteInKeys","pasteKeys","pasteReversedKeys","pasteOutKeys"])("reverts %s on failure, including original selection and static value",key=>{
    const {call,comp,layers:[a,b,c,d],frames,undo}=animationFixture();
    comp.selectedLayers=[a];call("copyKeys");
    b.p.setValueAtTime(4,60);b.inPoint=1;
    d.p.value=80;d.p.setValue=vi.fn();
    vi.spyOn(d.p,"setTemporalEaseAtKey").mockImplementationOnce(()=>{throw Error("ease");});
    comp.selectedLayers=[b,d];
    expect(call(key).reason).toBe("keysPasteRestored");
    expect(frames(b)).toEqual([4,12,100]);expect(b.p.selectedKeys).toEqual([1,2]);
    expect(d.p.numKeys).toBe(0);expect(d.p.setValue).toHaveBeenCalledWith(80);
    expect(undo).toEqual([1,0]);
  });
  it("reviews selected layers in timeline order and shifts all of their properties together",()=>{
    const {call,comp,layers:[a,b,c],frames,undo}=animationFixture();
    const extra=animationFixture().layers[0];
    extra.p.matchName="ADBE Rotate Z";
    extra.p.data.forEach(k=>k.t+=6/25);
    b.selectedProperties.push(extra.p);
    b.property=()=>({property:name=>name===extra.p.matchName?extra.p:b.p});
    comp.selectedLayers=[b,c,a];
    const r=call("staggerKeys");
    expect(r.rows.map(l=>l.index)).toEqual([1,3]);
    expect(r.rows[1].times.map(Math.round)).toEqual([4,6,12,14]);
    expect(undo).toEqual([]);
    expect(call("staggerKeys",r.token,[0,2])).toMatchObject({ok:true,count:4,layers:1});
    expect(frames(a)).toEqual([0,8]);expect(frames(b)).toEqual([6,14]);expect(frames(extra)).toEqual([8,16]);
    expect(b.p.keyValue(1)).toBe(20);
    expect(b.p.keyInTemporalEase(1)[0].influence).toBe(42);
    expect(b.p.selectedKeys).toEqual([1,2]);
    expect([b.inPoint,b.outPoint]).toEqual([0,10]);
    expect(undo).toEqual([1,0]);
    expect(call("staggerKeys",r.token,[0,2]).reason).toBe("stale");
  });
  it("guards playhead alignment and accepts consecutive edits with fresh reviews",()=>{
    const {call,comp,layers:[a,b],frames,undo}=animationFixture();
    comp.selectedLayers=[a,b];
    const r=call("staggerKeys");
    expect(r.playhead).toBe(50);
    comp.time=12/25;
    expect(call("staggerKeys",r.token,[50,46],true).reason).toBe("stale");
    expect(undo).toEqual([]);
    const fresh=call("staggerKeys");
    expect(call("staggerKeys",fresh.token,[12,8],true).ok).toBe(true);
    expect(frames(a)).toEqual([12,20]);expect(frames(b)).toEqual([12,20]);
    const next=call("staggerKeys");
    expect(call("staggerKeys",next.token,[-8,-8],true).ok).toBe(true);
    expect(frames(a)).toEqual([4,12]);expect(frames(b)).toEqual([4,12]);
    expect(undo).toEqual([1,0,1,0]);
  });
  it("refuses stale timing, bad shifts and selections of less than two keyed layers",()=>{
    const {call,comp,layers:[a,b],frames,undo}=animationFixture();
    comp.selectedLayers=[a];expect(call("staggerKeys").reason).toBe("keysLayers");
    comp.selectedLayers=[a,b];
    const r=call("staggerKeys");
    for(const deltas of [[3],[0,NaN],["2",0],[-1,5],[0,250]]) expect(call("staggerKeys",r.token,deltas).ok).toBe(false);
    b.p.data[1].t=.6;
    expect(call("staggerKeys",r.token,[0,5]).reason).toBe("stale");
    const second=call("staggerKeys");
    a.p.data[1].sel=false;
    expect(call("staggerKeys",second.token,[0,3]).reason).toBe("stale");
    expect(frames(b)).toEqual([4,15]);expect(undo).toEqual([]);
  });
  it("protects unselected keys, including keys crossed by the whole shifted interval",()=>{
    const {call,layers:[a,b],frames,undo}=animationFixture();
    b.p.setValueAtTime(.8,100);
    const r=call("staggerKeys");
    expect(r.rows[1].after).toBeCloseTo(8);
    expect(call("staggerKeys",r.token,[1,24]).reason).toBe("keysConflict");
    expect(frames(a)).toEqual([0,8]);expect(frames(b)).toEqual([4,12,20]);expect(undo).toEqual([]);
  });
  it("rolls back a failed stagger and keeps the animation clipboard independent",()=>{
    const {call,comp,layers:[a,b,c,d],frames,undo}=animationFixture();
    call("copyKeys");
    const r=call("staggerKeys");
    vi.spyOn(b.p,"setTemporalEaseAtKey").mockImplementationOnce(()=>{throw Error("ease");});
    expect(call("staggerKeys",r.token,[1,3]).reason).toBe("keysRestored");
    expect(frames(a)).toEqual([0,8]);expect(frames(b)).toEqual([4,12]);
    expect(a.p.selectedKeys).toEqual([1,2]);expect(b.p.selectedKeys).toEqual([1,2]);
    expect(undo).toEqual([1,0]);
    comp.selectedLayers=[c,d];expect(call("pasteKeys").count).toBe(4);
  });
  it("spaces distinct times globally with exact endpoints and coincident keys",()=>{
    const {call,layers:[a,b],frames,undo}=animationFixture();
    b.p.data[0].t=8/25; b.p.data[1].t=13/25;
    expect(call("spaceKeys")).toMatchObject({ok:true,count:4,layers:2});
    expect(a.p.keyTime(2)*25).toBeCloseTo(6.5);
    expect(b.p.keyTime(1)).toBe(a.p.keyTime(2));
    expect(frames(b)[1]).toBe(13);
    expect(a.p.keyValue(2)).toBe(40);
    expect(a.p.keyInTemporalEase(2)[0]).toMatchObject({speed:25,influence:42});
    expect(call("spaceKeys").count).toBe(0);
    expect(undo).toEqual([1,0]);
  });
  it("requires at least three distinct times for spacing",()=>{
    const {call,comp,layers:[a],undo}=animationFixture();
    comp.selectedLayers=[a];
    expect(call("spaceKeys").reason).toBe("keysThree");
    a.p.data[1].sel=false;
    expect(call("spaceKeys").reason).toBe("keysThree");
    expect(undo).toEqual([]);
  });
  it("restores earlier tracks and unselected neighbours after a mid-write error",()=>{
    const {call,layers:[a,b],frames,undo}=animationFixture();
    b.p.data[0].t=5/25; a.p.data[1].t=7/25;
    b.p.setValueAtTime(.08,13); b.p.setValueAtTime(2,25);
    vi.spyOn(b.p,"setValueAtTime").mockImplementationOnce(()=>{throw Error("write");});
    expect(call("spaceKeys").reason).toBe("keysRestored");
    expect(frames(a)).toEqual([0,7]);
    expect(frames(b)).toEqual([2,5,12,50]);
    expect(b.p.selectedKeys).toEqual([2,3]);
    expect(undo).toEqual([1,0]);
  });
  it("pairs by timeline order and reflects all tracks around a shared interval",()=>{
    const {call,comp,layers,frames,undo}=animationFixture();
    const [a,b,c,d]=layers;
    expect(call("copyKeys").count).toBe(4);
    comp.selectedLayers=[d,c];
    expect(call("pasteReversedKeys").count).toBe(4);
    expect(frames(c)).toEqual([54,62]);
    expect(frames(d)).toEqual([50,58]);
    expect(d.p.keyValue(1)).toBe(60);
    expect(c.p.keyOutTemporalEase(1)[0]).toMatchObject({speed:-25,influence:42});
    expect(call("reverseKeys").ok).toBe(true);
    expect(frames(a)).toEqual([0,8]);
    expect(frames(b)).toEqual([4,12]);
    expect(undo).toEqual([1,0,3693]);
  });
  it("rejects mismatches, wrong comps, locked layers and conflicts before writing",()=>{
    const {call,comp,layers,undo}=animationFixture();
    const [a,b,c,d]=layers;
    expect(call("pasteKeys").reason).toBe("keysClipboard");
    call("copyKeys");comp.selectedLayers=[c];
    expect(call("pasteKeys").reason).toBe("keysPair");
    comp.selectedLayers=[c,d];d.locked=true;
    expect(call("pasteKeys").reason).toBe("keysUnsupported");
    d.locked=false;d.p.setValueAtTime(2.3,30);
    expect(call("pasteKeys").reason).toBe("keysConflict");
    expect(c.p.numKeys).toBe(0);
    comp.id++;
    expect(call("pasteKeys").reason).toBe("keysClipboard");
    expect(undo).toEqual([]);
  });
  it("broadcasts and rejects incomplete or unsupported selections",()=>{
    const {call,comp,layers,frames}=animationFixture();
    const [a,b,c,d]=layers;
    comp.selectedLayers=[a];call("copyKeys");
    comp.selectedLayers=[c,d];expect(call("pasteKeys").count).toBe(4);
    expect(frames(c)).toEqual([50,58]);expect(frames(d)).toEqual([50,58]);
    c.p.setValueAtTime(2.1,42);
    expect(call("cloneKeys").reason).toBe("keysGap");
    comp.selectedLayers=[d];d.p.expression="value";
    expect(call("copyKeys").reason).toBe("keysUnsupported");
    expect(call("copyKeys","status").count).toBe(2);
    expect(call("copyKeys","clear").count).toBe(0);
    expect(call("pasteKeys").reason).toBe("keysClipboard");
  });
  it("clones the selection in either direction without replacing copied data",()=>{
    const {call,comp,layers:[a,b],frames}=animationFixture();
    comp.selectedLayers=[a];call("copyKeys");
    comp.selectedLayers=[b];expect(call("cloneKeys","reverseClone").count).toBe(2);
    expect(frames(b)).toEqual([4,12,50,58]);
    expect(b.p.keyValue(3)).toBe(60);
    comp.time=4;call("cloneKeys");
    expect(b.p.keyValue(5)).toBe(60);
    comp.time=6;call("pasteKeys");
    expect(b.p.keyValue(7)).toBe(0);
  });
  it("transfers only values or temporal easing after preflight",()=>{
    const {call,comp,layers:[a,b],frames}=animationFixture();
    comp.selectedLayers=[a];call("copyKeys");comp.selectedLayers=[b];
    b.p.data[0].outEase=[{speed:23,influence:44}];
    expect(call("copyKeys","values").ok).toBe(true);
    expect(frames(b)).toEqual([4,12]);expect(b.p.keyValue(1)).toBe(0);
    expect(b.p.keyOutTemporalEase(1)[0].speed).toBe(23);
    b.p.data[0].v=11;
    expect(call("copyKeys","ease").ok).toBe(true);
    expect(b.p.keyOutTemporalEase(1)[0].speed).toBe(12);
    expect(b.p.keyValue(1)).toBe(11);
    b.p.data[1].sel=false;
    expect(call("copyKeys","values").reason).toBe("keysMismatch");
    expect(b.p.keyValue(1)).toBe(11);
  });
  it("converts normalized handles to signed speeds, preserving times and outside handles",()=>{
    const {call,comp,layers:[a,b],frames,undo}=animationFixture();
    b.p.data[1].v=0;
    expect(call("curveKeys","apply",[0,0,1,1]).reason).toBe("keysCurve");
    expect(call("curveKeys","read").reason).toBe("keysCurve");
    expect(undo).toEqual([]);
    expect(call("curveKeys","apply",[.25,.5,.75,.5]).count).toBe(4);
    expect(a.p.keyOutTemporalEase(1)[0].speed).toBe(250);
    expect(b.p.keyInTemporalEase(2)[0].speed).toBeCloseTo(-125);
    expect(b.p.keyInTemporalEase(1)[0].speed).toBe(25);
    expect(frames(b)).toEqual([4,12]);comp.selectedLayers=[a];
    expect(call("curveKeys","read").curve).toEqual([.25,.5,.75,.5]);
    expect(undo).toEqual([1,0]);
  });
});
describe("native connections",()=>{
  function setup(selected="BDE",fault=""){
    const f=fixture(selected);
    const original=f.layers.filter(l=>l.selected);
    const state=installShapeFixture(f.comp,f.layers,fault);
    const run=(token="quick",spec=[0,0,0,0xffffff,3,0,0],lang="zh-CN")=>f.call("connectLayers",token,spec,lang);
    const open=()=>f.call("connectLayers","settings");
    const read=index=>runInNewContext(state.paths[index].property().expression,{
      thisLayer:{index:state.shape.index,effect:name=>()=> {
        const l=state.effects.find(e=>e.name===name).source;
        if(!l.index)throw Error("missing");
        return l;
      },fromComp:([x,y])=>[x-1,y-2]},
      createPath:(points,ins,outs,closed)=>({points,ins,outs,closed})
    });
    original.forEach((l,i)=>{
      l.anchorPoint=[i+1,2,0];l.pos=[10*i,10*i];
      l.toComp=function(anchor){
        if(anchor!==this.anchorPoint)throw Error("wrong anchor");
        return [this.pos[0]+(this.parent?.x??0),this.pos[1],50];
      };
    });
    return {...f,...state,original,run,open,read};
  }
  it("keeps the same anchors across name, order, position and parent changes",()=>{
    const f=setup();
    expect(f.run()).toEqual({ok:true,count:2});
    expect(f.effects.map(e=>e.source.name)).toEqual(["B","D","E"]);
    expect(f.read(0).points).toEqual([[-1,-2],[9,8]]);
    const [b,d]=f.original;b.name=d.name="same";b.parent={x:21};d.pos=[8,7];f.layers.reverse();
    expect(f.read(0).points).toEqual([[20,-2],[7,5]]);
    b.parent.x=41;expect(f.read(0).points[0]).toEqual([40,-2]);
    b.remove();
    expect(f.read(0).points).toEqual([[0,0],[0,0]]);
    expect(f.read(1).points).toEqual([[7,5],[19,18]]);
    expect(f.undo).toEqual([1,0]);
    expect(f.shape).toMatchObject({selected:true,inPoint:0,outPoint:8,name:"Nya 图层连线"});
    expect(f.values["ADBE Vector Stroke Width"]).toBe(3);
    expect(f.values["ADBE Vector Stroke Color"]).toEqual([1,1,1,1]);
  });
  it("connects two layers once and closes a sequence with a curved return edge",()=>{
    const pair=setup("AC");expect(pair.run().count).toBe(1);
    const f=setup();
    expect(f.run(f.open().token,[2,2,0,255,1.5,0,0],"ja").count).toBe(3);
    expect(f.read(2)).toMatchObject({points:[[19,18],[-1,-2]],closed:false});
    expect(f.read(2).outs[0][0]).not.toBe(0);
    expect(f.shape.name).toBe("Nya レイヤー接続");
  });
  it("uses the selected radial hub and a single dashed stroke through the CEP adapter",async()=>{
    const f=setup();
    const evalScript=vi.fn((script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host})));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const run=layerTool=>runner.run(layerToolId("connectLayers"),{hostAvailable:true,activeComp:true,selectedLayers:3,selectedKeys:0},{layerTool,languageId:"en"});
    const {data}=await run({connection:"settings"});
    expect(data.rows.map(r=>r.index)).toEqual([2,4,5]);
    const args={connection:"create",mode:"radial",path:"elbow",token:data.token,center:1,color:"#ff0080",width:2.5,dash:9,gap:4};
    expect((await run({...args,color:"bad"})).success).toBe(false);
    expect((await run({...args,width:NaN})).success).toBe(false);
    expect(evalScript).toHaveBeenCalledTimes(1);
    expect(await run(args)).toMatchObject({success:true,data:{count:2}});
    expect(f.shape.name).toBe("Nya Layer connections");
    expect(f.read(0).points).toEqual([[9,8],[4,8],[4,-2],[-1,-2]]);
    expect(f.read(1).points).toEqual([[9,8],[14,8],[14,18],[19,18]]);
    expect(f.values).toMatchObject({"ADBE Vector Stroke Dash 1":9,"ADBE Vector Stroke Gap 1":4,
      "ADBE Vector Stroke Color":[1,0,128/255,1],"ADBE Vector Stroke Width":2.5});
  });
  it("rejects unsafe input before mutation",()=>{
    expect(setup("A").run().reason).toBe("multi");
    expect(setup("").open().reason).toBe("no-selected-layer");
    const f=setup("BE");
    for(const spec of [[2,0,0,0,2,0,0],[1,1,2,0,1,0,0],[1,1,0,0,-3,0,0],[0,0,0,0,2,1,0],[0,0,0,0,2,1,Infinity],[0,3,0,0,2,0,0],[0,1,0,16777216,2,0,0],[]]){
      expect(f.run("quick",spec).reason).toBe("invalid-selection");
    }
    const token=f.open().token;f.original[1].name="new name";
    expect(f.run(token).reason).toBe("stale");
    f.original[1].locked=true;expect(f.run().reason).toBe("locked");
    f.original[1].locked=false;f.original[0].matchName="ADBE Camera Layer";
    expect(f.run().reason).toBe("connectionAnchor");
    expect(f.undo).toEqual([]);
  });
  it.each(["binding","expression","dash"])("rolls back %s failures",fault=>{
    const f=setup("BDE",fault);
    expect(f.run(f.open().token,[1,2,1,1,5,10,10]).reason).toBe("connectionFailed");
    expect(f.names()).toBe("ABCDEF");
    expect(f.layers.filter(l=>l.selected)).toEqual(f.original);
    expect(f.undo).toEqual([1,0]);
  });
});

class CompItem {}
class SolidSource {}
class MarkerValue {
  constructor(comment="") { Object.assign(this,{comment,label:0,duration:0}); }
}
function markerProperty() {
  const keys=[];
  return {
    get numKeys(){return keys.length;},get v(){return keys[0]?.value;},
    keyTime(i){return keys[i-1].time;},keyValue(i){return structuredClone(keys[i-1].value);},
    nearestKeyIndex(t){
      const nearest=keys.reduce((a,b)=>Math.abs(a.time-t)<Math.abs(b.time-t)?a:b);
      return keys.indexOf(nearest)+1;
    },
    setValueAtTime(time,value){
      const old=keys.find(k=>k.time===time);
      if(old)old.value=structuredClone(value);else keys.push({time,value:structuredClone(value)});
      keys.sort((a,b)=>a.time-b.time);
    },
    removeKey(i){if(!keys[i-1])throw Error();keys.splice(i-1,1);}
  };
}
function fixture(selected="BDE") {
  const layers=[], undo=[];
  const comp=Object.assign(new CompItem(),{id:100,selected:false,time:1,name:"测试",duration:8,workAreaStart:1,workAreaDuration:2,frameDuration:1/25,layer:i=>layers[i-1]});
  Object.defineProperty(comp,"numLayers",{get:()=>layers.length});
  function make(name) {
    const scale={value:[90,110,125],numKeys:0,setValue(v){this.value=v;}};
    const marker=markerProperty();
    return {name,selected:selected.includes(name),enabled:true,locked:false,solo:false,parent:null,
      startTime:0,inPoint:0,outPoint:4,label:3,scale,marker,
      get index(){return layers.indexOf(this)+1;},
      property(key){return key==="ADBE Marker"?marker:{property:()=>scale};},
      duplicate(){const c=Object.assign(make(name+"2"),{inPoint:this.inPoint,outPoint:this.outPoint,startTime:this.startTime});layers.splice(this.index-1,0,c);return c;},
      remove(){layers.splice(this.index-1,1);},
      moveBefore(target){if(!this.selected)throw Error();layers.splice(this.index-1,1);layers.splice(target.index-1,0,this);},
      moveToEnd(){if(!this.selected)throw Error();layers.push(layers.splice(this.index-1,1)[0]);}
    };
  }
  layers.push(...Array.from("ABCDEF",make));
  const app={project:{activeItem:comp,selection:[],showWindow:vi.fn()},beginUndoGroup:()=>undo.push(1),endUndoGroup:()=>undo.push(0)};
  const $={global:{JSON}};
  runInNewContext(source,{$,app,CompItem,MarkerValue,SolidSource});
  const host=$.global.NYAWORKS;
  const call=(...args)=>JSON.parse(host.runLayerTool(...args));
  const apply=(key,value,reverse=false)=>call(key,call(key).token,value,reverse);
  const reload=()=>{runInNewContext(source,{$,app,CompItem,MarkerValue,SolidSource});return $.global.NYAWORKS;};
  return {app,comp,layers,call,apply,undo,host,reload,names:()=>layers.map(l=>l.name).join(""),
    solo:()=>layers.filter(l=>l.solo).map(l=>l.name).join("")};
}

describe("transform clipboard",()=>{
  const pos="ADBE Position", rot="ADBE Rotate Z", opacity="ADBE Opacity";
  function setup(fault=""){
    const f=fixture("A");
    const {transforms,effects}=installMirrorFixture(f.comp,f.layers,fault);
    const prop=(layer,key)=>transforms.get(layer)[key];
    const select=names=>f.layers.forEach(l=>{l.selected=names.includes(l.name);});
    return {...f,effects,prop,select,copy:mask=>f.apply("copyProperties",mask)};
  }
  it("unlinks only exact generated expressions and freezes evaluated values",()=>{
    const {call,copy,apply,select,prop,layers:[a,b,c,d,e],undo}=setup();
    copy(10);select("CE");call("linkProperties");
    const rotation=prop(c,rot);
    rotation.valueAtTime=(t,raw)=>raw?0:58;
    prop(e,rot).expression+=" // custom";
    prop(e,opacity).expression="value * 0.5";
    expect(call("unlinkProperties")).toMatchObject({values:[null,[30,15,0].slice(0,2),null,58,null],counts:[0,2,0,1,0]});
    expect(apply("unlinkProperties",8)).toEqual({ok:true,count:1});
    expect(rotation.value).toBe(58);expect(rotation.expression).toBe("");
    expect(prop(e,rot).expressionEnabled).toBe(true);
    expect(prop(c,pos).expressionEnabled).toBe(true);
    expect(apply("unlinkProperties",2)).toEqual({ok:true,count:2});
    expect(call("unlinkProperties").reason).toBe("propertyNoLinks");
    expect(undo).toEqual([1,0,1,0,1,0]);
  });
  it("resets only common static fields, including parent and layer-specific defaults",()=>{
    const {call,apply,select,prop,layers:[a,b,c],undo}=setup();
    a.width=140;a.height=80;c.parent=a;c.nullLayer=true;
    select("AC");
    prop(c,opacity).expression="value";prop(c,opacity).expressionEnabled=false;
    prop(c,rot).value=27;
    expect(call("resetProperties")).toMatchObject({values:[[70,40],[150,100],[100,100],0,null],mixedMask:3});
    expect(apply("resetProperties",18).reason).toBe("invalid-selection");
    expect(apply("resetProperties",3).count).toBe(2);
    expect(prop(a,pos).value).toEqual([150,100,0]);
    expect(prop(c,pos).value).toEqual([0,0,0]);
    expect(prop(c,rot).value).toBe(27);
    expect(apply("resetProperties",3).count).toBe(0);
    expect(undo).toEqual([1,0]);
    select("AB");expect(call("resetProperties").values[1]).toBeNull();
    select("AD");expect(call("resetProperties").values[1]).toBeNull();
  });
  it("requires exactly two layers, previews both and swaps selected static fields",()=>{
    const {call,apply,select,prop,layers:[a,b,c],undo}=setup();
    expect(call("swapProperties").reason).toBe("propertyPair");
    select("ACE");expect(call("swapProperties").reason).toBe("propertyPair");
    select("AC");prop(a,opacity).value=55;prop(a,rot).value=90;
    const review=call("swapProperties");
    expect(review.values[1]).toEqual([10,5]);expect(review.other[1]).toEqual([30,15]);
    expect(call("swapProperties",review.token,18,false)).toEqual({ok:true,count:2});
    expect(prop(a,pos).value).toEqual([30,15,0]);expect(prop(c,pos).value).toEqual([10,5,0]);
    expect(prop(c,opacity).value).toBe(55);expect(prop(a,rot).value).toBe(90);
    expect(apply("swapProperties",4).count).toBe(0);
    expect(undo).toEqual([1,0]);
  });
  it.each(["resetProperties","swapProperties","unlinkProperties"])("rejects stale, invalid and replayed %s edits",key=>{
    const {call,select,copy,prop,layers:[a,b,c],comp}=setup();
    copy(2);select("CE");if(key==="unlinkProperties")call("linkProperties");
    const open=()=>call(key).token;
    let token=open();comp.time++;
    expect(call(key,token,2,false).reason).toBe("stale");
    token=open();prop(c,pos).value[0]++;
    expect(call(key,token,2,false).reason).toBe("stale");
    for (const v of [0,32,1.2,-2]) expect(call(key,open(),v,false).reason).toBe("invalid-selection");
    token=open();expect(call(key,token,2,false).ok).toBe(true);
    expect(call(key,token,2,false).reason).toBe("stale");
    c.locked=true;expect(call(key).reason).toBe("locked");
    c.locked=false;c.threeDLayer=true;expect(call(key).reason).toBe("propertyUnsupported");
  });
  it.each(["resetProperties","swapProperties","unlinkProperties"])("rolls back %s on a late write failure",key=>{
    const {call,select,copy,apply,prop,layers:[a,b,c,d,e],undo}=setup();
    copy(2);select("CE");if(key==="unlinkProperties")call("linkProperties");
    const p=prop(e,pos),old=p.setValue;
    p.setValue=function(){this.setValue=old;throw Error("write");};
    expect(apply(key,2).reason).toBe("propertyFailed");
    expect(prop(c,pos).value).toEqual([30,15,0]);
    expect(prop(c,pos).expressionEnabled).toBe(key==="unlinkProperties");
    expect(p.expressionEnabled).toBe(key==="unlinkProperties");
    expect(undo.slice(-2)).toEqual([1,0]);
  });
  it("freezes only chosen values, skips the source and supports repeated pastes",()=>{
    const {layers:[a,b,c,d,e],call,prop,select,copy,undo}=setup();
    prop(a,rot).value=37;
    prop(a,rot).selected=true;
    expect(call("copyProperties")).toMatchObject({selectedMask:8,values:[[0,0],[10,5],[100,100],37,100]});
    expect(copy(10)).toEqual({ok:true,count:2});
    prop(a,pos).value[0]=9;prop(a,rot).value=90;
    select("ACE");prop(c,opacity).value=26;
    expect(call("pasteProperties")).toEqual({ok:true,count:2});
    expect(prop(a,pos).value[0]).toBe(9);
    expect(prop(c,pos).value).toEqual([10,5,0]);
    expect(prop(c,opacity).value).toBe(26);
    expect(prop(e,rot).value).toBe(37);
    expect(call("pasteProperties").count).toBe(0);
    expect(undo).toEqual([1,0]);
    select("B");expect(copy(2).ok).toBe(true);
    select("D");expect(call("pasteProperties").reason).toBe("propertyUnsupported");
    expect(call("copyProperties").values[1]).toBeNull();
    expect(copy(8).ok).toBe(true);
    select("B");expect(call("pasteProperties").ok).toBe(true);
  });
  it("links through one control per layer and falls back to the original value after deletion",()=>{
    const {layers,prop,effects,call,copy,select,undo}=setup();
    const [a,,c]=layers;
    copy(31);select("CE");
    expect(call("linkProperties")).toEqual({ok:true,count:2});
    expect(effects).toHaveLength(2);
    a.name=c.name="same";layers.reverse();
    const read=()=>runInNewContext(prop(c,rot).expression,{value:13,thisLayer:{index:c.index,
      effect:name=>()=>effects.find(e=>e.layer===c && e.name===name).source}});
    a.transform={rotation:43};expect(read()).toBe(43);
    a.transform.rotation=65;expect(read()).toBe(65);
    a.remove();effects[0].source=null;expect(read()).toBe(13);
    expect(call("linkProperties").reason).toBe("propertyMissing");
    expect(undo).toEqual([1,0]);
  });
  it("checks token, playhead, values, layer type and selection before copying",()=>{
    const {layers:[a],call,comp,prop,copy,select,undo}=setup();
    expect(call("pasteProperties").reason).toBe("propertyEmpty");
    for(const mask of [0,-1,32,1.5,"2"]) expect(copy(mask).reason).toBe("invalid-selection");
    const open=()=>call("copyProperties").token;
    let token=open();comp.time++;
    expect(call("copyProperties",token,2,false).reason).toBe("stale");
    token=open();prop(a,pos).value[1]++;
    expect(call("copyProperties",token,2,false).reason).toBe("stale");
    token=open();select("B");
    expect(call("copyProperties",token,2,false).reason).toBe("stale");
    select("AB");expect(call("copyProperties").reason).toBe("propertySource");
    select("A");a.threeDLayer=true;expect(call("copyProperties").reason).toBe("propertySource");
    expect(undo).toEqual([]);
  });
  it.each(["pasteProperties","linkProperties"])("preflights the whole batch for %s",key=>{
    const {layers:[a,b,c,d,e],call,copy,select,prop,undo}=setup();
    copy(2);expect(call(key).reason).toBe("propertyTarget");
    select("CE");e.locked=true;expect(call(key).reason).toBe("locked");
    e.locked=false;e.threeDLayer=true;expect(call(key).reason).toBe("propertyUnsupported");
    e.threeDLayer=false;prop(e,pos).numKeys=2;
    expect(call(key).reason).toBe("propertyProtected");
    prop(e,pos).numKeys=0;prop(e,pos).expression="value";prop(e,pos).expressionEnabled=false;
    expect(call(key).reason).toBe("propertyProtected");
    prop(a,pos).expression="value";
    expect(call("linkProperties").reason).toBe("propertyExpression");
    expect(undo).toEqual([]);
  });
  it("restores earlier writes and removes newly created controls on error",()=>{
    const {layers:[a,b,c,d,e],call,copy,select,prop,undo,effects}=setup();
    copy(2);select("CE");
    const target=prop(e,pos);
    const original=target.setValue;
    target.setValue=function(v){this.setValue=original;throw Error("write");};
    expect(call("pasteProperties").reason).toBe("propertyFailed");
    expect(prop(c,pos).value).toEqual([30,15,0]);
    Object.defineProperty(target,"expressionError",{get:()=>"broken",set:()=>{}});
    expect(call("linkProperties").reason).toBe("propertyFailed");
    expect(effects).toHaveLength(0);
    expect(prop(c,pos).expressionEnabled).toBe(false);
    expect(undo).toEqual([1,0,1,0]);
  });
});

describe("advanced markers and ordering",()=>{
  it("round-trips Unicode, percent signs, quotes and line breaks through the CEP runner",async()=>{
    const f=fixture("B");
    const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:1,selectedKeys:0};
    const run=layerTool=>runner.run(layerToolId("addMarker"),context,{layerTool});
    const review=await run({marker:"edit"});
    expect(review.success).toBe(true);
    const comment="动画 100% ' \"\n第二行";
    const result=await run({marker:"apply",token:review.data.token,mode:"edit",comment,label:12,frames:5,step:1,count:1});
    expect(result.success).toBe(true);
    expect(f.layers[1].marker.v).toEqual({comment,label:12,duration:.2});
    expect((await run({marker:"remove"})).data.count).toBe(1);
  });
  it("sets label, comment and duration on markers while retaining other metadata",()=>{
    const f=fixture("AB"), m=f.layers[0].marker;
    m.setValueAtTime(1,{comment:"before",label:4,duration:.4,url:"original",chapter:"one"});
    const review=f.call("addMarker","edit");
    expect(review.common).toEqual({comment:null,label:null,frames:null});
    expect(f.call("addMarker",review.token,[0,8,5,1,1,0],encodeURIComponent("开始 ' \"")).count).toBe(2);
    expect(m.v).toMatchObject({comment:"开始 ' \"",label:8,duration:.2,url:"original",chapter:"one"});
    expect(f.layers[1].marker.v.comment).toBe("开始 ' \"");
    expect(f.call("addMarker","remove").count).toBe(2);
    expect(m.numKeys).toBe(0);
    expect(f.undo).toEqual([1,0,1,0]);
  });
  it("copies topmost markers at exact timeline times and skips occupied keys",()=>{
    const f=fixture("BC"), [a,b]=f.layers.slice(1,3).map(l=>l.marker);
    a.setValueAtTime(.4,new MarkerValue("A"));
    a.setValueAtTime(1.75,{comment:"B",label:8,duration:.1,url:"test"});
    b.setValueAtTime(.4,new MarkerValue("keep"));
    const review=f.call("addMarker","batch");
    expect(review.sourceCount).toBe(2);
    expect(f.call("addMarker",review.token,[4,0,0,1,1,0],"")).toMatchObject({count:1,skipped:1});
    expect(b.v.comment).toBe("keep");
    expect(b.keyTime(2)).toBe(1.75);
    expect(b.keyValue(2)).toEqual(a.keyValue(2));
  });
  it("aligns marker copies to selected in points and respects occupied, layer and comp boundaries",()=>{
    const f=fixture("ACD"),[a,fixed,b,c]=f.layers;
    a.inPoint=1;b.inPoint=2;b.outPoint=3;c.inPoint=7.5;c.outPoint=9;
    [0.5,1,1.25,1.5,2].forEach(t=>a.marker.setValueAtTime(t,{comment:"M"+t,label:3,duration:.2,url:"page"}));
    b.marker.setValueAtTime(2.25,new MarkerValue("keep"));
    const copy=()=>f.call("addMarker",f.call("addMarker","batch").token,[5,0,0,1,1,0],"");
    expect(copy()).toMatchObject({count:4,skipped:6});
    expect(b.marker.keyTime(1)).toBe(2);
    expect(b.marker.keyValue(2).comment).toBe("keep");
    expect(b.marker.keyValue(3)).toEqual(a.marker.keyValue(4));
    expect(c.marker.keyTime(2)).toBe(7.75);
    expect(fixed.marker.numKeys).toBe(0);
    expect(copy()).toMatchObject({count:0,skipped:10});
    expect(f.undo).toEqual([1,0]);
  });
  it("numbers per time slot across layers through the CEP bridge, preserving padding and conflicts",async()=>{
    const f=fixture("AC"),[a,,c]=f.layers;
    a.marker.setValueAtTime(1.4,new MarkerValue("keep"));
    const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:2,selectedKeys:0};
    const run=layerTool=>runner.run(layerToolId("addMarker"),context,{layerTool});
    const review=await run({marker:"batch"});
    const opts={marker:"apply",token:review.data.token,mode:"interval",comment:"拍_",label:6,frames:5,step:10,count:3};
    for(const numberStart of ["","1.2","0000000","-1"]) expect((await run({...opts,numberStart})).success).toBe(false);
    expect((await run({...opts,numberStart:"009"})).data).toMatchObject({count:5,skipped:1});
    expect(a.marker.v).toMatchObject({comment:"拍_009",label:6,duration:.2});
    expect(a.marker.keyValue(2).comment).toBe("keep");
    expect(c.marker.keyValue(2).comment).toBe("拍_010");
    for (const l of [a,c]) expect(l.marker.keyValue(3).comment).toBe("拍_011");
  });
  it("rejects invalid numbering and stale in points before writing",()=>{
    const f=fixture("AB");
    f.layers[0].marker.setValueAtTime(2,new MarkerValue("source"));
    const token=f.call("addMarker","batch").token;
    for(const args of [[1,0,0,1,1,0,-1,2],[1,0,0,1,1,0,100,2],[1,0,0,1,1,0,1,7],[5,0,0,1,1,0,1,1]]) {
      expect(f.call("addMarker",token,args,"").ok).toBe(false);
    }
    const next=f.call("addMarker","batch").token;
    f.layers[1].inPoint=.5;
    expect(f.call("addMarker",next,[5,0,0,1,1,0],"").reason).toBe("stale");
    expect(f.undo).toEqual([]);
  });
  it("places regular, in-point and last-frame markers without replacing existing keys",()=>{
    const f=fixture("B"), m=f.layers[1].marker;
    const apply=(mode,count=1)=>f.call("addMarker",f.call("addMarker","batch").token,[mode,2,0,10,count,0],"X");
    expect(apply(1,3).count).toBe(3);
    expect(apply(1,3).skipped).toBe(3);
    expect(apply(2).count).toBe(1);
    expect(apply(3).count).toBe(1);
    expect([1,2,3,4,5].map(i=>m.keyTime(i))).toEqual([0,1,1.4,1.8,3.96]);
    expect(f.call("addMarker","remove").count).toBe(1);
    expect([1,2,3,4].map(i=>m.keyTime(i))).toEqual([0,1.4,1.8,3.96]);
  });
  it("rejects stale edits, invalid intervals, oversized batches and changes beyond comp end",()=>{
    const f=fixture("AB");
    const review=()=>f.call("addMarker","batch").token;
    const batch=(token,step=1,count=3)=>f.call("addMarker",token,[1,0,0,step,count,0],"");
    let token=review();f.comp.time+=1;
    expect(batch(token).reason).toBe("stale");
    token=review();f.layers[0].marker.setValueAtTime(2,new MarkerValue("user"));
    expect(batch(token).reason).toBe("stale");
    expect(batch(review(),0).ok).toBe(false);
    expect(batch(review(),1,3000).reason).toBe("markerLimit");
    expect(batch(review(),75,3).reason).toBe("markerRange");
    expect(f.undo).toEqual([]);
  });
  it("restores changed keys if a later marker cannot be written",()=>{
    const f=fixture("AB");
    f.layers[0].marker.setValueAtTime(1,new MarkerValue("original"));
    f.layers[1].marker.setValueAtTime=()=>{throw Error();};
    const token=f.call("addMarker","edit").token;
    expect(f.call("addMarker",token,[0,1,0,1,1,0],"new").ok).toBe(false);
    expect(f.layers[0].marker.v.comment).toBe("original");
    expect(f.undo).toEqual([1,0]);
  });
  it("compares the final digit run without rounding, keeps ties stable and leaves missing numbers last",()=>{
    const f=fixture("ABCDEF");
    const names=["Logo 10","v3 cut 02","Logo 2","Title","9007199254740993","9007199254740992"];
    f.layers.forEach((l,i)=>l.name=names[i]);
    const review=f.call("sortLayers");
    expect(review.orders[6]).toEqual([[1,2,0,5,4,3],[4,5,0,1,2,3]]);
    expect(f.undo).toEqual([]);
    expect(f.call("sortLayers",review.token,6,false).ok).toBe(true);
    expect(f.layers.map(l=>l.name)).toEqual(review.orders[6][0].map(i=>names[i]));
  });
  it("uses duration instead of out point and ignores floating point noise",()=>{
    const f=fixture("BDE");
    Object.assign(f.layers[1],{inPoint:1,outPoint:4});
    Object.assign(f.layers[3],{inPoint:4.1,outPoint:5.1});
    Object.assign(f.layers[4],{inPoint:0,outPoint:1});
    expect(f.apply("sortLayers",7).ok).toBe(true);
    expect(f.names()).toBe("ADCEBF");
  });
  it("uses project source names, keeps sourceless layers last and rejects stale previews",()=>{
    const f=fixture("BDE");
    f.layers[3].source={name:"z"};
    f.layers[4].source={name:"A"};
    const review=f.call("sortLayers");
    expect(review.orders[8]).toEqual([[2,1,0],[1,2,0]]);
    f.layers[3].source.name="a";
    expect(f.call("sortLayers",review.token,8,false).reason).toBe("stale");
    expect(f.undo).toEqual([]);
    expect(f.apply("sortLayers",8).ok).toBe(true);
    expect(f.names()).toBe("ADCEBF");
  });
  it("rejects changed types, malformed permutations and invalid modes",()=>{
    const f=fixture("AB"),review=f.call("sortLayers");
    expect(isToolReview(review)).toBe(true);
    review.orders[0][0]=[0,0];
    expect(isToolReview(review)).toBe(false);
    f.layers[0].nullLayer=true;
    expect(f.call("sortLayers",review.token,4,false).reason).toBe("stale");
    expect(f.apply("sortLayers",9).reason).toBe("invalid-selection");
    expect(f.undo).toEqual([]);
  });
  it("applies the exact preview even for shuffle across noncontiguous slots",()=>{
    const f=fixture("BDEF"),review=f.call("sortLayers");
    const selected=f.layers.filter(l=>l.selected);
    const expected=review.orders[5][0].map(i=>selected[i]);
    expect(f.call("sortLayers",review.token,5,false).ok).toBe(true);
    expect(f.layers.filter(l=>l.selected)).toEqual(expected);
    expect(f.layers[2].name).toBe("C");
  });
  it("uses numeric labels with stable ties even in descending order",()=>{
    const f=fixture("BDE");
    f.layers[1].label=0;f.layers[3].label=f.layers[4].label=12;
    expect(f.apply("sortLayers",3,true).ok).toBe(true);
    expect(f.names()).toBe("ADCEBF");
  });
  it("groups by layer type without moving unrelated slots",()=>{
    const f=fixture("ABDEF");
    f.layers[0].nullLayer=true;
    f.layers[1].matchName="ADBE Vector Layer";
    f.layers[3].matchName="ADBE Text Layer";
    f.layers[4].source=new CompItem();
    f.layers[5].source={mainSource:{isStill:true}};
    expect(f.apply("sortLayers",4).ok).toBe(true);
    expect(f.names()).toBe("DBCEFA");
  });
  it("always shuffles within selected slots and respects matte boundaries",()=>{
    const f=fixture("BD");
    expect(f.apply("sortLayers",5).ok).toBe(true);
    expect(f.names()).toBe("ADCBEF");
    f.layers[2].hasTrackMatte=true;
    expect(f.apply("sortLayers",5).reason).toBe("matte");
    expect(f.undo).toEqual([1,0]);
  });
});

function spatial(selected="ABDE") {
    const f=fixture(selected);
    f.comp.width=400; f.comp.height=300;
    for (const [index,layer] of f.layers.entries()) {
      const transform={};
      const position={value:[index*100,0,0],numKeys:0,setValue(value){this.value=value.slice();},valueAtTime(){return this.value;}};
      const anchor={value:[0,0,0],valueAtTime(){return this.value;}};
      transform["ADBE Position"]=position;transform["ADBE Anchor Point"]=anchor;
      layer.property=name=>name==="ADBE Transform Group"?{property:propertyName=>transform[propertyName]}:null;
      layer.sourceRectAtTime=()=>({left:0,top:0,width:20,height:20});
      transform["ADBE Scale"]={value:[100,100]};
      transform["ADBE Rotate Z"]={value:0,numKeys:0,setValue(n){this.value=n;}};
      layer.transform=transform;
    }
    return f;
  }
describe("grid and radial layout",()=>{
  const run=(f,key,args)=>f.call(key,f.call(key,"settings","en").token,args,"en");
  const positions=f=>f.layers.filter(l=>l.selected).map(l=>l.transform["ADBE Position"].value.slice(0,2).map(n=>Math.round(n*100)/100));
  it("fixes the first center in timeline order and leaves incomplete rows left aligned",()=>{
    const f=spatial("BDE");
    expect(run(f,"gridLayers",[2,12.5,-5,0]).ok).toBe(true);
    expect(positions(f)).toEqual([[100,0],[132.5,0],[100,15]]);
    expect(run(f,"gridLayers",[2,12.5,-5,0]).count).toBe(0);
    expect(f.undo).toEqual([1,0]);
  });
  it("centers a grid with mixed widths and compensates for a selected parent",()=>{
    const f=spatial("ABC");
    f.layers[0].sourceRectAtTime=()=>({left:0,top:0,width:40,height:20});
    f.layers[2].parent=f.layers[0];
    expect(run(f,"gridLayers",[2,10,20,1]).ok).toBe(true);
    expect(positions(f)).toEqual([[155,120],[215,120],[10,40]]);
  });
  it("distributes a full circle once or includes both ends of a reverse arc",()=>{
    const f=spatial();
    expect(run(f,"radialLayers",[50,0,360,0]).ok).toBe(true);
    expect(positions(f)).toEqual([[190,90],[240,140],[190,190],[140,140]]);
    const arc=spatial("BDE");
    expect(run(arc,"radialLayers",[100,90,-180,0]).ok).toBe(true);
    expect(positions(arc)).toEqual([[290,140],[190,40],[90,140]]);
  });
  it("faces outward around off-center anchors and rolls back rotation and position together",()=>{
    const f=spatial("AB");
    const b=f.layers[1].transform;
    const rotation=b["ADBE Rotate Z"];
    const apply=()=>run(f,"radialLayers",[50,0,90,1]);
    rotation.expressionEnabled=true;
    expect(apply().reason).toBe("rotationBlocked");
    expect(f.undo).toEqual([]);
    rotation.expressionEnabled=false;
    const set=b["ADBE Position"].setValue;
    b["ADBE Position"].setValue=()=>{};
    expect(apply().reason).toBe("distributionFailed");
    expect(positions(f)).toEqual([[0,0],[100,0]]);
    expect(rotation.value).toBe(0);
    b["ADBE Position"].setValue=set;
    expect(apply().ok).toBe(true);
    expect(rotation.value).toBeCloseTo(90);
    expect(positions(f)).toEqual([[190,90],[260,140]]);
  });
  it("rejects stale contexts and out-of-range parameters before an undo group",()=>{
    const f=spatial("BD");
    for(const args of [[3,10,10,0],[1.2,1,1,0],[2,Infinity,0,0]]) expect(run(f,"gridLayers",args).reason).toBe("invalid-selection");
    for(const args of [[0,0,360,0],[100,0,0,0],[30,0,361,0]]) expect(run(f,"radialLayers",args).reason).toBe("invalid-selection");
    const token=f.call("gridLayers","settings","en").token;
    f.comp.time+=1;
    expect(f.call("gridLayers",token,[1,1,1,0],"en").reason).toBe("stale");
    expect(f.undo).toEqual([]);
  });
});

describe("visible-bound layer distribution",()=>{
  it("opens a review and evenly distributes visible bounds while retaining endpoints",()=>{
    const f=spatial();
    const review=f.call("distributeLayers","settings","en");
    expect(review).toMatchObject({ok:true,key:"distributeLayers",rows:[{name:"A"},{name:"B"},{name:"D"},{name:"E"}]});
    expect(f.call("distributeLayers",review.token,[0,0,0],"en")).toMatchObject({ok:true,count:4});
    const x=f.layers.filter(l=>l.selected).map(l=>l.property("ADBE Transform Group").property("ADBE Position").value[0]);
    expect(x[0]).toBe(0);expect(x[1]).toBeCloseTo(400/3,8);expect(x[2]).toBeCloseTo(800/3,8);expect(x[3]).toBe(400);
  });
  it("uses the requested fixed visible-edge gap and supports vertical distribution",()=>{
    const f=spatial();
    const review=f.call("distributeLayers","settings","en");
    expect(f.call("distributeLayers",review.token,[1,1,30],"en")).toMatchObject({ok:true,count:4});
    expect(f.layers.filter(l=>l.selected).map(l=>l.property("ADBE Transform Group").property("ADBE Position").value[1])).toEqual([0,50,100,150]);
  });
  it("routes distribution review and execution through the shared Action runner",async()=>{
    const f=spatial();
    const evalScript=vi.fn((script,callback)=>callback(runInNewContext(script,{NYAWORKS:f.host})));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:4,selectedKeys:0};
    const open=await runner.run(layerToolId("distributeLayers"),context,{languageId:"en"});
    expect(open).toMatchObject({success:true,data:{key:"distributeLayers",rows:[{name:"A"},{name:"B"},{name:"D"},{name:"E"}]}});
    const result=await runner.run(layerToolId("distributeLayers"),context,{languageId:"en",layerTool:{distribution:"apply",token:open.data.token,axis:"x",mode:"fixed",spacing:30}});
    expect(result).toMatchObject({success:true,data:{count:4}});
    expect(evalScript).toHaveBeenCalledTimes(2);
  });
  it("measures unequal sizes, offsets, rotation and negative scale before spacing",()=>{
    const f=spatial("ABC"),[a,b,c]=f.layers;
    a.sourceRectAtTime=()=>({left:4,top:0,width:50,height:20});
    b.transform["ADBE Scale"].value=[-200,100];
    c.transform["ADBE Rotate Z"].value=90;
    const token=f.call("distributeLayers","settings","en").token;
    expect(f.call("distributeLayers",token,[0,0,0],"en").ok).toBe(true);
    // A ends at 54, C begins at 180. B is 40 wide, so both gaps are 43.
    expect(b.transform["ADBE Position"].value[0]).toBeCloseTo(137);
    expect(f.undo).toEqual([1,0]);
  });
  it("compensates for the selected parent and maps a rotated scaled parent to separated positions",()=>{
    const f=spatial("ABC"),[,b,c]=f.layers;
    b.transform["ADBE Rotate Z"].value=90;
    b.transform["ADBE Scale"].value=[100,200];
    c.parent=b;
    const tr=c.transform, x=tr["ADBE Position_0"]={value:5}, y=tr["ADBE Position_1"]={value:-100,numKeys:0,setValue(n){this.value=n;}};
    Object.assign(tr["ADBE Position"],{dimensionsSeparated:true,getSeparationFollower:i=>[x,y][i]});
    expect(f.call("distributeLayers",f.call("distributeLayers","settings","en").token,[0,1,10],"en").ok).toBe(true);
    expect(b.transform["ADBE Position"].value[0]).toBeCloseTo(70);
    expect(y.value).toBeCloseTo(-25);
    expect(x.value).toBe(5);
  });
  it("translates animation keys together and restores them on a refused write",()=>{
    const f=spatial("ABC"),[,b,c]=f.layers;
    const keys=[[100,1,0],[120,9,0]],p=b.transform["ADBE Position"];
    Object.assign(p,{numKeys:2,keyValue:i=>keys[i-1],setValueAtKey(i,v){keys[i-1]=v;},valueAtTime:()=>keys[0]});
    const go=()=>f.call("distributeLayers",f.call("distributeLayers","settings","en").token,[0,1,10],"en");
    const set=c.transform["ADBE Position"].setValue;
    c.transform["ADBE Position"].setValue=()=>{};
    expect(go().reason).toBe("distributionFailed");
    expect(keys).toEqual([[100,1,0],[120,9,0]]);
    c.transform["ADBE Position"].setValue=set;
    expect(go().ok).toBe(true);
    expect(keys).toEqual([[30,1,0],[50,9,0]]);
    expect(go().count).toBe(0);
    expect(f.undo).toEqual([1,0,1,0]);
  });
  it("rejects stale frames and 3D ancestors without an undo group",()=>{
    const f=spatial(), open=()=>f.call("distributeLayers","settings","en").token;
    const token=open(); f.comp.time++;
    expect(f.call("distributeLayers",token,[0,1,10],"en").reason).toBe("stale");
    f.layers[1].parent={threeDLayer:true};
    expect(f.call("distributeLayers",open(),[0,1,10],"en").reason).toBe("distribution2D");
    expect(f.undo).toEqual([]);
  });
  it("rejects insufficient selections, expressions and malformed specifications before changes",()=>{
    const pair=spatial("AB");
    const open=()=>pair.call("distributeLayers","settings","en").token;
    expect(pair.call("distributeLayers",open(),[0,0,0],"en").reason).toBe("distributionMulti");
    expect(pair.call("distributeLayers",open(),[0,1,-5.5],"en").count).toBe(2);
    expect(pair.layers[1].transform["ADBE Position"].value[0]).toBe(14.5);
    const f=spatial();
    f.layers[1].property("ADBE Transform Group").property("ADBE Position").expressionEnabled=true;
    const review=f.call("distributeLayers","settings","en");
    expect(f.call("distributeLayers",review.token,[0,0,0],"en").reason).toBe("distributionExpression");
    expect(f.call("distributeLayers",review.token,[0,1,Infinity],"en").reason).toBe("invalid-selection");
    expect(f.undo).toEqual([]);
  });
});

describe("layer timing",()=>{
  it.each([["extendToStart",0,4],["extendToEnd",1,8],["extendBoth",0,8]])("extends only the requested ends with %s",(key,start,end)=>{
    const f=fixture("ACD");
    f.comp.displayStartTime=3600;
    f.comp.time=3.2;
    Object.assign(f.layers[0],{startTime:-2,inPoint:1});
    Object.assign(f.layers[2],{inPoint:-1,outPoint:10});
    Object.assign(f.layers[3],{inPoint:1,outPoint:4});
    expect(f.call(key)).toMatchObject({ok:true,count:2});
    expect(f.layers[0]).toMatchObject({inPoint:start,outPoint:end,startTime:-2,selected:true});
    expect(f.layers[1]).toMatchObject({inPoint:0,outPoint:4,selected:false});
    expect(f.layers[2]).toMatchObject({inPoint:-1,outPoint:10});
    expect(f.layers[3]).toMatchObject({inPoint:start,outPoint:end});
    expect(f.call(key)).toMatchObject({ok:true,count:0});
    expect(f.undo).toEqual([1,0]);
  });
  it("retains either overhang and uses the exact exclusive end at fractional rates",()=>{
    const f=fixture("AB");
    f.comp.frameDuration=1001/30000;
    f.comp.duration=245*f.comp.frameDuration;
    f.layers[0].inPoint=-2;
    Object.assign(f.layers[1],{inPoint:1,outPoint:10});
    expect(f.call("extendBoth").count).toBe(2);
    expect(f.layers[0]).toMatchObject({inPoint:-2,outPoint:f.comp.duration});
    expect(f.layers[1]).toMatchObject({inPoint:0,outPoint:10});
  });
  it.each([[1,8,100],[0,7,100],[0,8,-100]])("rejects insufficient or reversed source spans (%s, %s, %s) before writing",(startTime,duration,stretch)=>{
    const f=fixture("AB");
    Object.assign(f.layers[1],{inPoint:2,startTime,stretch,source:{duration}});
    expect(f.call("extendBoth").reason).toBe("sourceRange");
    expect(f.layers[0].outPoint).toBe(4);
    expect(f.undo).toEqual([]);
  });
  it("extends stills, time-remapped layers and stretched sources within range",()=>{
    const f=fixture("ABC");
    f.layers[0].source={duration:1,mainSource:{isStill:true}};
    Object.assign(f.layers[1],{source:{duration:1},timeRemapEnabled:true});
    Object.assign(f.layers[2],{source:{duration:4},stretch:200});
    expect(f.call("extendBoth").count).toBe(3);
    expect(f.layers.slice(0,3).every(l=>l.outPoint===8)).toBe(true);
  });
  it("checks locks and rolls back both endpoints when a later write fails",()=>{
    const f=fixture("AB");
    for(const layer of f.layers.slice(0,2)) layer.inPoint=1;
    f.layers[1].locked=true;
    expect(f.call("extendBoth").reason).toBe("locked");
    expect(f.undo).toEqual([]);
    f.layers[1].locked=false;
    Object.defineProperty(f.layers[1],"outPoint",{get:()=>4,set:()=>{}});
    expect(f.call("extendBoth").reason).toBe("timeWrite");
    expect(f.layers.slice(0,2).every(l=>l.inPoint===1 && l.outPoint===4)).toBe(true);
    expect(f.undo).toEqual([1,0]);
  });
  it.each([["trimIn",1,4],["trimOut",0,1.04],["matchWorkArea",1,3]])("applies %s to selected layers without shifting their content",(key,start,end)=>{
    const f=fixture("AC");
    f.layers[0].startTime=-2;
    expect(f.call(key)).toMatchObject({ok:true,count:2});
    for(const i of [0,2]) expect([f.layers[i].inPoint,f.layers[i].outPoint]).toEqual([start,end]);
    expect(f.layers[0].startTime).toBe(-2);
    expect(f.layers[1].inPoint).toBe(0);
    expect(f.call(key).count).toBe(0);
    expect(f.undo).toEqual([1,0]);
  });
  it("handles disjoint work areas even with strict in/out setter order",()=>{
    const f=fixture("A"),layer=f.layers[0];
    let start=0,end=1;
    Object.defineProperties(layer,{
      inPoint:{get:()=>start,set:v=>{if(v>=end)throw Error();start=v;}},
      outPoint:{get:()=>end,set:v=>{if(v<=start)throw Error();end=v;}}
    });
    f.comp.workAreaStart=4;
    expect(f.call("matchWorkArea").count).toBe(1);
    expect([start,end]).toEqual([4,6]);
    f.comp.workAreaStart=0;
    expect(f.call("matchWorkArea").count).toBe(1);
    expect([start,end]).toEqual([0,2]);
  });
  it("keeps each in point, handles fractional frame rates and rejects stale durations",()=>{
    const f=fixture("AB");
    f.comp.frameDuration=1001/30000;
    f.layers[1].inPoint=.125;
    const review=f.call("setDuration");
    expect(review.frameDuration).toBe(f.comp.frameDuration);
    expect(review.initialFrames).toBe(120);
    expect(f.call("setDuration",review.token,30,false).count).toBe(2);
    expect(f.layers[0].outPoint).toBeCloseTo(1.001,8);
    expect(f.layers[1].outPoint).toBeCloseTo(1.126,8);
    const {token}=f.call("setDuration");
    f.layers[1].inPoint=.25;
    expect(f.call("setDuration",token,7,false).reason).toBe("stale");
    for(const length of [0,-1,1.5,Infinity]) expect(f.apply("setDuration",length).ok).toBe(false);
    expect(f.undo).toEqual([1,0]);
  });
  it("preflights invalid spans, locks and source boundaries before changing any layers",()=>{
    const f=fixture("AB");
    f.layers[1].outPoint=1;
    expect(f.call("trimIn").reason).toBe("timeSpan");
    f.layers[1].locked=true;
    expect(f.call("matchWorkArea").reason).toBe("locked");
    f.layers[1].locked=false;
    f.layers[1].source={duration:2,mainSource:{isStill:false}};
    f.layers[1].stretch=50;
    expect(f.apply("setDuration",26).reason).toBe("sourceRange");
    expect(f.layers[0].outPoint).toBe(4);
    expect(f.undo).toEqual([]);
  });
  it("splits only intersecting layers at the exact playhead, selecting later segments",()=>{
    const f=fixture("ABC");
    f.layers[0].startTime=-1;
    f.layers[0].inPoint=.12;
    f.layers[1].inPoint=1;
    expect(f.call("splitLayer")).toMatchObject({ok:true,count:2,skipped:1});
    expect(f.names()).toBe("A2ABC2CDEF");
    expect(f.layers[0]).toMatchObject({startTime:-1,inPoint:1,outPoint:4,selected:true});
    expect(f.layers[1]).toMatchObject({startTime:-1,inPoint:.12,outPoint:1,selected:false});
    expect(f.layers[2]).toMatchObject({name:"B",inPoint:1,outPoint:4,selected:true});
    expect(f.call("splitLayer").reason).toBe("splitPoint");
    expect(f.undo).toEqual([1,0]);
  });
  it("protects matte dependencies and rolls back a failed split",()=>{
    const f=fixture("AB");
    f.layers[1].isTrackMatte=true;
    expect(f.call("splitLayer").reason).toBe("matte");
    expect(f.undo).toEqual([]);
    f.layers[1].isTrackMatte=false;
    const reject=()=>{throw Error("write");};
    for(const layer of f.layers.slice(0,2)) {
      const duplicate=layer.duplicate.bind(layer);
      layer.duplicate=()=>{const copy=duplicate();if(f.comp.numLayers===8) Object.defineProperty(copy,"inPoint",{get:()=>0,set:reject});return copy;};
    }
    expect(f.call("splitLayer").ok).toBe(false);
    expect(f.names()).toBe("ABCDEF");
    expect(f.layers.slice(0,2).every(l=>l.selected && l.outPoint===4)).toBe(true);
    expect(f.undo).toEqual([1,0]);
  });
  it("restores earlier layers if a host silently refuses the next trim",()=>{
    const f=fixture("AB");
    Object.defineProperty(f.layers[1],"inPoint",{get:()=>0,set:()=>{}});
    expect(f.call("trimIn").ok).toBe(false);
    expect(f.layers[0].inPoint).toBe(0);
    expect(f.undo).toEqual([1,0]);
  });
});
  it("allows still images, time remapping and sufficient stretched footage to fill the work area",()=>{
    const f=fixture("ABC");
    f.layers[0].source={duration:1,mainSource:{isStill:true}};
    f.layers[1].source={duration:1};
    f.layers[1].timeRemapEnabled=true;
    f.layers[2].source={duration:4};
    f.layers[2].stretch=150;
    f.comp.workAreaStart=0;
    f.comp.workAreaDuration=6;
    expect(f.call("matchWorkArea").count).toBe(3);
    expect(f.layers.slice(0,3).every(layer=>layer.outPoint===6)).toBe(true);
    expect(f.undo).toEqual([1,0]);
  });

describe("layer tools in the ExtendScript host",()=>{
  it("selects distinct footage, precomp and current comp together without changing timeline selection",()=>{
    const f=fixture("ABCD");
    const previous={selected:true};
    f.app.project.selection=[previous];
    const footage={id:7,selected:false}, precomp=Object.assign(new CompItem(),{id:8,selected:false});
    f.layers[0].source=f.layers[1].source=footage;
    f.layers[2].source=precomp;
    expect(f.call("locateLayerSource")).toMatchObject({ok:true,count:3,skipped:0,currentComp:true});
    expect(f.comp.selected).toBe(true);
    expect(f.app.project.showWindow).toHaveBeenCalledWith(true);
    expect([previous.selected,footage.selected,precomp.selected]).toEqual([false,true,true]);
    expect(f.layers.filter(l=>l.selected).map(l=>l.name).join("")).toBe("ABCD");
    expect(f.undo).toEqual([]);
  });
  it("selects the current comp once for text, shapes, cameras and lights, even with inaccessible source",()=>{
    const f=fixture("ABCD");
    f.layers[0].source=null;
    Object.defineProperty(f.layers[2],"source",{get(){throw Error("no AV source");}});
    f.layers[3].locked=true;
    expect(f.call("locateLayerSource")).toMatchObject({ok:true,count:1,skipped:0,currentComp:true});
    expect(f.comp.selected).toBe(true);
    expect(f.call("openSourceFolder").reason).toBe("noSourceFolder");
    expect(f.undo).toEqual([]);
  });
  it("resolves generated solid sources including null and adjustment layers to the comp",()=>{
    const f=fixture("ABC");
    f.layers[0].nullLayer=true;
    f.layers[1].adjustmentLayer=true;
    for(const layer of f.layers.slice(0,3)) layer.source={id:layer.index,mainSource:new SolidSource(),selected:false};
    expect(f.call("locateLayerSource")).toMatchObject({ok:true,count:1,currentComp:true});
    expect(f.comp.selected).toBe(true);
    expect(f.layers.some(layer=>layer.source?.selected)).toBe(false);
  });
  it("keeps imported sources and nested comps as direct targets even without a local file",()=>{
    const f=fixture("AB");
    f.layers[0].source={id:7,file:{exists:false}};
    f.layers[1].source=Object.assign(new CompItem(),{id:8});
    expect(f.call("locateLayerSource")).toMatchObject({ok:true,count:2,skipped:0});
    expect(f.comp.selected).toBe(false);
    expect(f.layers[0].source.selected && f.layers[1].source.selected).toBe(true);
  });
  it("keeps project selection with no selected layers or a selection failure",()=>{
    const f=fixture("B"), previous={selected:true};
    f.app.project.selection=[previous];
    f.layers[1].selected=false;
    expect(f.call("locateLayerSource").reason).toBe("no-selected-layer");
    expect(f.app.project.showWindow).not.toHaveBeenCalled();
    f.layers[0].selected=f.layers[1].selected=true;
    f.layers[1].source={id:6,get selected(){return false;},set selected(value){}};
    expect(f.call("locateLayerSource").reason).toBe("sourceFailed");
    expect(f.comp.selected).toBe(false);
    expect(previous.selected).toBe(true);
  });
  it("opens a single existing source folder once, never executes files or opens multiple windows",()=>{
    const f=fixture("ABC");
    const parent={fsName:"G:/素材",exists:true,execute:vi.fn(()=>true)};
    const file={exists:true,parent,execute:vi.fn()};
    f.layers[0].source={id:1,file};
    f.layers[1].source={id:2,file:{...file,parent:{...parent,fsName:"G:/other"}}};
    expect(f.call("openSourceFolder").reason).toBe("multipleFolders");
    expect(parent.execute).not.toHaveBeenCalled();
    f.layers[1].source.file.parent={...parent};
    expect(f.call("openSourceFolder")).toEqual({ok:true,count:1,skipped:1});
    expect(parent.execute).toHaveBeenCalledTimes(1);
    expect(file.execute).not.toHaveBeenCalled();
    parent.execute.mockReturnValue(false);
    expect(f.call("openSourceFolder").reason).toBe("folderFailed");
    parent.exists=false;
    f.layers[1].source.file.exists=false;
    expect(f.call("openSourceFolder").reason).toBe("noSourceFolder");
    expect(f.undo).toEqual([]);
  });
  it.each([[3,false,"ABDECF"],[3,true,"ACBDEF"],[1,false,"BDEACF"],[6,true,"ACFBDE"]])
    ("moves a non-contiguous selection relative to #%s below=%s",(index,below,expected)=>{
      const f=fixture();
      const review=f.call("moveToLayer");
      expect(review.destinations.map(d=>d.index)).toEqual([1,3,6]);
      expect(f.call("moveToLayer",review.token,index,below).ok).toBe(true);
      expect(f.names()).toBe(expected);
      expect(f.undo).toEqual([1,0]);
    });
  it("rejects invalid targets and stale snapshots, including identical layer names",()=>{
    expect(fixture("ABCDEF").call("moveToLayer").reason).toBe("noDestination");
    const f=fixture();
    for (const i of [0,2,7]) expect(f.apply("moveToLayer",i).reason).toBe("invalid-selection");
    const submit=()=>{const token=f.call("moveToLayer").token;return ()=>f.call("moveToLayer",token,3,false);};
    let move=submit();
    f.layers[2].name="A";
    expect(move().reason).toBe("stale");
    move=submit();
    [f.layers[0],f.layers[2]]=[f.layers[2],f.layers[0]];
    expect(move().reason).toBe("stale");
    move=submit();
    f.layers[2].locked=true;
    expect(move().reason).toBe("stale");
    f.layers[2].hasTrackMatte=true;
    expect(f.apply("moveToLayer",3,true).reason).toBe("matte");
    expect(f.undo).toEqual([]);
  });
  it("does not start undo when the layers are already next to the target",()=>{
    const f=fixture("BC");
    expect(f.apply("moveToLayer",4).count).toBe(0);
    expect(f.undo).toEqual([]);
  });
  it.each([["moveUp","BADECF"],["moveDown","ACBFDE"],
    ["toTop","BDEACF"],["toBottom","ACFBDE"],["reverseOrder","AECDBF"]])("orders %s without moving unselected objects directly",(key,names)=>{
    const f=fixture();
    expect(f.call(key).ok).toBe(true);
    expect(f.names()).toBe(names);
    expect(f.undo).toEqual([1,0]);
  });
  it("keeps ties stable and swaps only selected slots",()=>{
    const f=fixture();
    f.layers[1].inPoint=2;
    expect(f.apply("sortLayers",1).ok).toBe(true);
    expect(f.names()).toBe("ADCEBF");
    expect(f.apply("sortLayers",0,true).ok).toBe(true);
    expect(f.names()).toBe("AECDBF");
  });
  it("moves blocks at a boundary independently and refuses matte dependencies",()=>{
    const f=fixture("ABD");
    expect(f.call("moveUp").count).toBe(1);
    expect(f.names()).toBe("ABDCEF");
    f.layers[3].hasTrackMatte=true;
    expect(f.call("toBottom").reason).toBe("matte");
    expect(f.undo).toEqual([1,0]);
  });
  it("sets and randomizes only selected labels, including clearing the label",()=>{
    const f=fixture();
    expect(f.apply("setLabel",16).count).toBe(3);
    expect(f.call("randomLabel").count).toBe(3);
    expect(f.layers.every(l=>l.selected ? l.label>0 && l.label<16 : l.label===3)).toBe(true);
    expect(f.apply("setLabel",0).count).toBe(3);
  });
  it("isolates only the selection, then restores the exact previous solos even without a selection",()=>{
    const f=fixture();
    f.layers[0].solo=true;
    f.layers[1].solo=true;
    f.layers[1].enabled=false;
    for(const l of f.layers) Object.defineProperty(l,"enabled",{writable:false});
    expect(f.call("soloLayers")).toMatchObject({soloMode:"isolated",soloCount:3});
    expect(f.solo()).toBe("BDE");
    for(const layer of f.layers) layer.selected=false;
    expect(f.call("soloLayers").soloMode).toBe("restored");
    expect(f.solo()).toBe("AB");
    expect(f.call("soloLayers").reason).toBe("no-selected-layer");
    expect(f.undo).toEqual([1,0,1,0]);
  });
  it("keeps visibility independent from solo",()=>{
    const f=fixture();
    f.layers[0].solo=true;
    f.call("visibility");
    expect(f.layers.every(l=>l.selected!==l.enabled)).toBe(true);
    expect(f.solo()).toBe("A");
  });
  it("matches the union of selected label colors, including label zero, and retains locks",()=>{
    const f=fixture("BC");
    f.layers.forEach((l,i)=>{l.label=[0,0,8,8,5,9][i];});
    f.layers[0].locked=true;
    f.layers[4].solo=true;
    expect(f.call("soloLayers","label").soloCount).toBe(4);
    expect(f.solo()).toBe("ABCD");
    expect(f.layers[0].locked).toBe(true);
    f.call("soloLayers");
    expect(f.solo()).toBe("E");
    expect(f.layers[0].locked).toBe(true);
    expect(f.call("soloLayers","bad").ok).toBe(false);
  });
  it("keeps comp sessions separate through a reload and a layer reorder",()=>{
    const f=fixture("B"), g=fixture("F");
    f.comp.id=1;g.comp.id=2;
    f.layers[0].solo=true;
    f.call("soloLayers");
    f.app.project.activeItem=g.comp;
    f.call("soloLayers");
    expect(g.solo()).toBe("F");
    f.layers.reverse();
    f.app.project.activeItem=f.comp;
    const refreshed=f.reload();
    expect(JSON.parse(refreshed.runLayerTool("soloLayers")).soloMode).toBe("restored");
    expect(f.solo()).toBe("A");
    f.app.project.activeItem=g.comp;
    f.call("soloLayers");
    expect(g.solo()).toBe("");
  });
  it("discards stale state after native undo or manual solo edits",()=>{
    const f=fixture("B");
    f.call("soloLayers");
    f.layers[1].solo=false;
    expect(f.call("soloLayers").soloMode).toBe("isolated");
    f.layers[4].solo=true;
    f.call("soloLayers");
    expect(f.solo()).toBe("B");
    f.call("soloLayers");
    expect(f.solo()).toBe("BE");
  });
  it("rolls back partial writes without consuming the restore session",()=>{
    const f=fixture("BD");
    f.layers[0].solo=true;
    f.call("soloLayers");
    Object.defineProperty(f.layers[3],"solo",{writable:false});
    expect(f.call("soloLayers").ok).toBe(false);
    expect(f.solo()).toBe("BD");
    Object.defineProperty(f.layers[3],"solo",{writable:true});
    expect(f.call("soloLayers").soloMode).toBe("restored");
    expect(f.solo()).toBe("A");
  });
  it("passes Ctrl through the runner and allows an empty selection to restore",async()=>{
    const f=fixture("B");
    f.layers[0].label=1;
    const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:1,selectedKeys:0};
    await runner.run(layerToolId("soloLayers"),context,{layerModifier:"ctrl"});
    expect(f.solo()).toBe("BCDEF");
    f.layers[1].selected=false;
    const result=await runner.run(layerToolId("soloLayers"),{...context,selectedLayers:0});
    expect(result.data.soloMode).toBe("restored");
    expect(f.solo()).toBe("");
  });
  it("duplicates once per layer and selects just the copies",()=>{
    const f=fixture();
    expect(f.call("duplicateLayer").count).toBe(3);
    expect(f.names()).toBe("AB2BCD2DE2EF");
    expect(f.layers.filter(l=>l.selected).map(l=>l.name)).toEqual(["B2","D2","E2"]);
  });
  it("does not overwrite markers or open an undo group for a no-op",()=>{
    const f=fixture(); const marker=f.layers[1].marker;
    marker.setValueAtTime(1,"original");
    expect(f.call("addMarker").count).toBe(2);
    expect(f.call("addMarker").count).toBe(0);
    expect(marker.v).toBe("original");
    expect(f.undo).toEqual([1,0]);
  });
  it("checks all scales before flipping and preserves the other axes",()=>{
    const f=fixture();
    f.layers[4].scale.numKeys=1;
    expect(f.call("flipX").reason).toBe("scale");
    expect(f.undo).toEqual([]);
    f.layers[4].scale.numKeys=0;
    f.call("flipX"); f.call("flipY");
    expect(f.layers[1].scale.value).toEqual([-90,-110,125]);
    expect(f.layers[2].scale.value).toEqual([90,110,125]);
  });
  it("supports parent assignment, unlinking and reverse chains and rejects cycles",()=>{
    const f=fixture(); const [a,b,,d,e]=f.layers;
    expect(f.apply("linkParent",1).count).toBe(2);
    expect(b.parent).toBe(d);expect(e.parent).toBe(d);
    expect(f.call("unlinkParent").count).toBe(2);
    b.parent=a;a.parent=e;
    expect(f.apply("chainParent",0).reason).toBe("cycle");
    expect(f.apply("chainParent",0,true).count).toBe(2);
    expect(b.parent).toBe(d);expect(d.parent).toBe(e);
  });
  it("offsets relative to original start times with signed frames",()=>{
    const f=fixture();f.layers[1].startTime=2;
    expect(f.apply("offset",-3,true).count).toBe(2);
    expect(f.layers.map(l=>l.startTime)).toEqual([0,1.76,0,-.12,0,0]);
  });
  it("aligns trimmed layers in groups via the CEP executor",async()=>{
    const f=fixture();
    f.comp.displayStartFrame=100;
    f.layers[1].inPoint=0.4;
    f.layers[3].inPoint=0.8;
    f.layers[4].inPoint=1.2;
    f.layers[3].startTime=-2;
    const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:3,selectedKeys:0};
    const id=layerToolId("offset");
    const {data}=await runner.run(id,context);
    expect(data.timing).toEqual({display:100,playhead:25,end:200});
    const {deltas,playhead}=offsetPlan(data.rows,data.timing,
      {mode:"stagger",anchor:"firstLayer",reverse:false,amount:3,stride:2,seed:1});
    expect(deltas).toEqual([0,-10,-17]);
    expect(f.undo).toEqual([]);
    f.comp.time=0.8;
    const applied=await runner.run(id,context,{layerTool:{token:data.token,deltas,playhead}});
    expect(applied.data.count).toBe(2);
    expect(f.layers.map(l=>l.startTime)).toEqual([0,0,0,-2.4,-.68,0]);
    expect(f.undo).toEqual([1,0]);
  });
  it("allows a single layer and protects playhead alignment from a stale preview",()=>{
    const f=fixture("C");
    const review=f.call("offset");
    f.comp.time=2;
    expect(f.call("offset",review.token,[25],"playhead").reason).toBe("stale");
    expect(f.undo).toEqual([]);
    expect(f.call("offset",f.call("offset").token,[50],"playhead").count).toBe(1);
    expect(f.layers[2].startTime).toBe(2);
  });
  it("checks all offset deltas before writing, including invalid lengths, numbers and ranges",()=>{
    const f=fixture();
    for(const deltas of [[1,2],[1,2,NaN],[1,2,"3"],[1,2,9999999]]) {
      expect(f.call("offset",f.call("offset").token,deltas,"fixed").ok).toBe(false);
    }
    expect(f.undo).toEqual([]);
    expect(f.layers.every(l=>l.startTime===0)).toBe(true);
  });
  it("restores earlier start times when a later layer rejects a write",()=>{
    const f=fixture();
    Object.defineProperty(f.layers[4],"startTime",{writable:false});
    expect(f.call("offset",f.call("offset").token,[10,20,30],"fixed").reason).toBe("host-error");
    expect(f.layers.every(l=>l.startTime===0)).toBe(true);
    expect(f.undo).toEqual([1,0]);
  });
  it("rejects stale, malformed, locked or missing targets and closes the undo group on error",()=>{
    const f=fixture();const review=f.call("setLabel");
    expect(f.call("setLabel",review.token,17,false).ok).toBe(false);
    f.layers[1].selected=false;
    expect(f.call("setLabel",review.token,2,false).reason).toBe("stale");
    f.layers[4].locked=true;
    expect(f.call("visibility").reason).toBe("locked");
    expect(f.call("unknown").ok).toBe(false);
    expect(fixture("").call("addMarker").reason).toBe("no-selected-layer");
    expect(f.undo).toEqual([]);
    f.layers[4].locked=false;f.layers[4].duplicate=()=>{throw Error();};
    expect(f.call("duplicateLayer").reason).toBe("partial");
    expect(f.undo).toEqual([1,0]);
  });
  it("routes all layer tools from the registry through the real executor into the mock host",async()=>{
    expect(Object.values(toolGroups).flat().sort()).toEqual([...layerTools].sort());
    expect(layerTools.length).toBe(83);
    const context={hostAvailable:true,activeComp:true,selectedLayers:3,selectedKeys:0};
    for(const key of layerTools){
      if(isExpressionUtility(key) || toolGroups.cleanup.includes(key)){
        const f=expressionHost();
        const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
        const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
        const result=await runner.run(layerToolId(key),context);
        expect(result.success).toBe(true);
        continue;
      }
      if(isKeyTool(key) || isMotion(key) || isExpression(key)){
        const {host,call,comp,layers}=animationFixture();
        if(key.includes("paste")){
          if(["pasteInKeys","pasteRelativeKeys","pasteOutKeys"].includes(key)) comp.selectedLayers=[layers[0]];
          if(key==="pasteRelativeKeys"){
            for(const l of layers) positions(l,[600,450]);
            layers[0].p.data[0].v=[100,200];layers[0].p.data[1].v=[180,200];
          }
          call("copyKeys");
          comp.selectedLayers=layers.slice(2);
        }
        const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:host}));
        const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
        const run=layerTool=>runner.run(layerToolId(key),context,{layerTool});
        if(key==="separateDimensions"){
          for(const l of layers){Object.assign(l.p,{matchName:"ADBE Position",isSeparationLeader:true});l.property=()=>({property:()=>l.p});}
          expect(await run()).toMatchObject({success:true,data:{count:2}});
        }else if(isExpression(key)){
          for(const l of layers)Object.assign(l.p,{canSetExpression:true,expression:"value+2",expressionEnabled:true});
          const preview=await run(key==="removeExpressions"?{expressionPreview:true}:undefined);
          expect(preview.success).toBe(true);
          const expression={transferExpressions:"copy",switchExpressions:"disable",removeExpressions:"remove"}[key];
          expect(await run({token:preview.data.token,expression,picks:[0]})).toMatchObject({success:true,data:{count:1}});
        }else if(isMotion(key)){
          layers.forEach(mockMotionEffects);
          for(const l of layers) Object.assign(l.p,{canSetExpression:true,expressionEnabled:true,value:l.index===1 && key!=="followMotion"?25:[1,2,3]});
          if(key==="elasticScale" || key==="markerTrigger")for(const l of layers){
            const original=l.property;
            l.property=id=>id==="ADBE Marker"?{numKeys:2}:id==="ADBE Transform Group"?{property:()=>l.p}:original(id);
            if(key==="elasticScale")Object.assign(l.p,{matchName:"ADBE Scale",value:[100,100,100]});
          }
          if(toolGroups.graphics.includes(key)){
            if(key==="arrowMotion"){
              comp.selectedLayers=[layers[0]];
              installArrowMock(comp,layers[0]);
            }else for(const l of layers){
              const text=key==="typeMotion" || key==="numberMotion",original=l.property;
              Object.assign(l.p,{name:text?"Text":"Opacity",matchName:text?"ADBE Text Document":"ADBE Opacity",value:100,valueAtTime:()=>({text:"Score 2"})});
              l.property=id=>id==="ADBE Text Properties"||id==="ADBE Transform Group"?{property:()=>l.p}:original(id);
            }
          }
          const preview=await run();
          expect(preview.data.rows).toHaveLength(key==="arrowMotion"?1:2);
          const token=preview.data.token;
          expect((await run({token,motion:[NaN]})).success).toBe(false);
          const motion={arrowMotion:[25,0,5,20,0,0],typeMotion:[3,0,1],numberMotion:[0,100,50,0,0],fadeMotion:[10,10],blinkMotion:[2,3,10,50],wiggle:[2,15],overshoot:[3,20,5],loopMotion:[1],bounceMotion:[2,35,4],
            spinMotion:[90,1],swingMotion:[1,20,-90,2],followMotion:[3,5,100],elasticScale:[2,30,4,2],stepMotion:[3],universalLoop:[1,2,1],markerTrigger:[2,-5]}[key];
          expect(await run({token,motion})).toMatchObject({success:true,data:{count:key==="followMotion"||key==="arrowMotion"?1:2}});
          if(key!=="arrowMotion")expect(layers[0].p.expression).toContain("// NYAWORKS "+key);
          expect((await run()).data.rows.find(r=>r.prior).prior).toEqual(motion);
        } else if(key==="valueKeys"){
          const preview=await run();
          expect(preview.data.rows).toHaveLength(4);
          const token=preview.data.token;
          expect((await run({token,edit:[3,0,NaN]})).success).toBe(false);
          expect(await run({token,edit:[3,0,5]})).toMatchObject({success:true,data:{count:4,layers:2}});
        } else if(key==="staggerKeys"){
          const preview=await run();
          expect(preview).toMatchObject({success:true,data:{key:"staggerKeys",display:0}});
          expect(preview.data.rows).toHaveLength(2);
          expect((await run({token:preview.data.token,stagger:[NaN,1]})).success).toBe(false);
          expect(await run({token:preview.data.token,stagger:[0,-1]})).toMatchObject({success:true,data:{count:2,layers:1}});
        } else if(key==="spaceKeys") {
          layers[1].p.data[0].t=.08;
          expect(await run()).toMatchObject({success:true,data:{count:4,layers:2}});
        } else if(key==="copyKeys" || key==="curveKeys") {
          expect(await run()).toMatchObject({success:true,data:{count:0}});
          expect(await run(key==="copyKeys"?{keys:"copy"}:{keys:"apply",curve:[.3,0,.7,1]})).toMatchObject({success:true,data:{count:4,layers:2}});
        } else expect(await run()).toMatchObject({success:true,data:{count:4,layers:2}});
        continue;
      }
      const properties=toolGroups.properties.includes(key);
      const {host,layers,comp,apply,call}=properties?fixture("A"):toolGroups.arrangement.includes(key)?spatial("BDE"):fixture();
      if(properties){
        installMirrorFixture(comp,layers);
        if(key!=="copyProperties"){
          expect(apply("copyProperties",2).ok).toBe(true);
          layers[0].selected=false;layers[2].selected=true;
          if(key==="swapProperties") layers[4].selected=true;
          if(key==="unlinkProperties") expect(call("linkProperties").count).toBe(1);
        }
      } else if(key==="mirrorLayers") installMirrorFixture(comp,layers);
      else if(!toolGroups.arrangement.includes(key)) installShapeFixture(comp,layers);
      layers[1].source={id:1,file:{exists:true,parent:{exists:true,execute:()=>true}}};
      const evalScript=vi.fn((script,cb)=>cb(runInNewContext(script,{NYAWORKS:host})));
      const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
      const result=await runner.run(layerToolId(key),context);
      expect(result.success,key+" "+JSON.stringify(result.error)).toBe(true);
      if(result.data.token){
        const next=await runner.run(layerToolId(key),context,{layerTool:properties
          ? {propertyMask:2,token:result.data.token}
          : key==="distributeLayers"
          ? {distribution:"apply",axis:"x",mode:"fixed",spacing:16,token:result.data.token}
          : key==="gridLayers" ? {arrange:key,token:result.data.token,columns:2,gapX:12,gapY:4,center:true}
          : key==="radialLayers" ? {arrange:key,token:result.data.token,radius:50,start:0,sweep:360,outward:true}
          : {token:result.data.token,value:["offset","moveToLayer","setDuration"].includes(key)?1:0,reverse:false}});
        expect(next.success,key).toBe(true);
      }
      if (key!=="soloLayers") expect((await runner.run(layerToolId(key),{...context,selectedLayers:0})).error.detail).toBe("selectedLayers");
    }
  });
  it("mirrors layer copies across the composition centre and keeps their originals",()=>{
    const f=fixture("CE"),mock=installMirrorFixture(f.comp,f.layers);
    f.comp.width=300;
    const b=f.layers.find(l=>l.name==="C"),e=f.layers.find(l=>l.name==="E");
    mock.transforms.get(b)["ADBE Position"].value=[120,70,0];
    mock.transforms.get(e)["ADBE Position"].value=[450,320,0];
    mock.transforms.get(b)["ADBE Rotate Z"].value=30;
    expect(f.call("mirrorLayers","quick",[0,0,-1],"zh-CN")).toMatchObject({ok:true,count:2,linked:false});
    const mirror=f.layers.find(l=>l.name==="C · 镜像");
    expect(mock.transforms.get(mirror)["ADBE Position"].value).toEqual([180,70,0]);
    expect(mock.transforms.get(mirror)["ADBE Scale"].value).toEqual([-100,100,100]);
    expect(mock.transforms.get(mirror)["ADBE Rotate Z"].value).toBe(-30);
    expect(f.layers.filter(l=>l.name==="C"||l.name==="E")).toHaveLength(2);
    expect(f.layers.filter(l=>l.selected).map(l=>l.name)).toEqual(["C · 镜像","E · 镜像"]);
    expect(f.undo).toEqual([1,0]);
  });
  it("sends a fractional axis shift through CEP and reflects about the reference anchor",async()=>{
    const f=fixture("CE"),mock=installMirrorFixture(f.comp,f.layers);
    const evalScript=(script,cb)=>cb(runInNewContext(script,{NYAWORKS:f.host}));
    const runner=createActionRunner({registry:coreActionRegistry,executors:{host:createCepHostExecutor({__adobe_cep__:{evalScript}})}});
    const context={hostAvailable:true,activeComp:true,selectedLayers:2,selectedKeys:0};
    const run=layerTool=>runner.run(layerToolId("mirrorLayers"),context,{languageId:"en",layerTool});
    const review=await run({mirror:"settings"});
    const opts={mirror:"create",token:review.data.token,axis:"x",linked:false,reference:1};
    for(const offset of [NaN,Infinity,30001,null,"1",1.123]) expect((await run({...opts,offset})).success).toBe(false);
    expect((await run({...opts,offset:-12.25})).success).toBe(true);
    const copy=f.layers.find(l=>l.selected);
    expect(mock.transforms.get(copy)["ADBE Position"].value).toEqual([45.5,15,0]);
    expect(f.undo).toEqual([1,0]);
  });
  it("offsets the reflection parent once for keyframed layers",()=>{
    const f=fixture("B"),mock=installMirrorFixture(f.comp,f.layers);
    const review=f.call("mirrorLayers","settings");
    expect(f.call("mirrorLayers",review.token,[1,0,-1,15.5],"en").helpers).toBe(1);
    const rig=f.layers.find(l=>l.name==="Nya Mirror axis");
    expect(rig.property("ADBE Transform Group").property("ADBE Position").value).toEqual([0,231]);
  });
  it("evaluates linked vertical reflection, including scale and a moving reference",()=>{
    const f=fixture("CE"),mock=installMirrorFixture(f.comp,f.layers);
    const review=f.call("mirrorLayers","settings");
    expect(f.call("mirrorLayers",review.token,[1,1,1,-20],"en").ok).toBe(true);
    const tr=mock.transforms.get(f.layers.find(l=>l.selected));
    let y=100;
    const env={value:null,thisLayer:{index:1,effect:name=>()=>name.includes("reference")?{toComp:()=>[0,y]}:
      {index:2,transform:{position:[10,30],scale:[90,110]}}}};
    const read=name=>runInNewContext(tr["ADBE "+name].expression,env);
    expect(read("Position")).toEqual([10,130]);
    expect(read("Scale")).toEqual([90,-110]);
    y=80;expect(read("Position")).toEqual([10,90]);
  });
  it("applies linked comp offsets only on the root of the mirrored hierarchy",()=>{
    const f=fixture("CE"),mock=installMirrorFixture(f.comp,f.layers);
    f.layers[4].parent=f.layers[2];
    const review=f.call("mirrorLayers","settings");
    expect(f.call("mirrorLayers",review.token,[0,1,-1,7.5],"en").ok).toBe(true);
    const [parent,child]=f.layers.filter(l=>l.selected);
    expect(child.parent).toBe(parent);
    const pos=l=>l.property("ADBE Transform Group").property("ADBE Position").expression;
    expect(runInNewContext(pos(parent.parent),{value:null,thisComp:{width:300}})).toEqual([315,0]);
    expect(pos(child)).not.toContain("axis");
  });
  it("rejects malformed axis offsets and unsupported references before duplicating",()=>{
    const f=fixture("CE");installMirrorFixture(f.comp,f.layers);
    for (const offset of [Infinity,NaN,"1",null,-30001,.001]) {
      const r=f.call("mirrorLayers","settings");
      expect(f.call("mirrorLayers",r.token,[0,0,-1,offset],"en").reason).toBe("invalid-selection");
    }
    expect(f.call("mirrorLayers","quick",[0,0,-1,5],"en").ok).toBe(false);
    f.layers[4].threeDLayer=true;
    const r=f.call("mirrorLayers","settings");
    expect(f.call("mirrorLayers",r.token,[0,1,1,5],"en").reason).toBe("mirror2D");
    expect(f.undo).toEqual([]);
  });
  it("opens settings and creates linked mirrors with stable layer controls",()=>{
    const f=fixture("BDE"),mock=installMirrorFixture(f.comp,f.layers);
    const review=f.call("mirrorLayers","settings");
    expect(review.rows.map(r=>r.name)).toEqual(["B","D","E"]);
    expect(f.call("mirrorLayers",review.token,[0,1,1],"en")).toMatchObject({ok:true,count:2,linked:true});
    const mirrors=f.layers.filter(l=>l.name.endsWith("· Linked mirror"));
    expect(mirrors).toHaveLength(2);
    expect(mock.effects.filter(e=>e.layer===mirrors[0]).map(e=>e.source.name)).toEqual(["B","D"]);
    expect(mock.effects.filter(e=>e.layer===mirrors[1]).map(e=>e.source.name)).toEqual(["E","D"]);
    expect(mirrors[0].property("ADBE Transform Group").property("ADBE Position").expression).toContain("ref.toComp(ref.anchorPoint)[0]");
  });
  it("preserves separated dimensions and animated keys through a hidden reflection parent",()=>{
    const f=fixture("BD"),mock=installMirrorFixture(f.comp,f.layers);f.comp.width=300;f.comp.height=200;
    f.layers.find(l=>l.name==="D").parent=f.layers.find(l=>l.name==="A");
    expect(mock.transforms.get(f.layers.find(l=>l.name==="D"))["ADBE Position"].dimensionsSeparated).toBe(true);
    const review=f.call("mirrorLayers","settings");
    expect(f.call("mirrorLayers",review.token,[1,0,-1],"ja")).toMatchObject({ok:true,count:2,linked:false,helpers:2});
    expect(f.layers.some(l=>l.name==="Nya ミラー軸"&&l.enabled===false)).toBe(true);
    expect(f.layers.find(l=>l.name==="D · ミラー").parent.name).toBe("Nya 親 · A");
  });
  it("rejects unsupported layers and cleans up after host failure",()=>{
    const f=fixture("BD");installMirrorFixture(f.comp,f.layers);
    expect(f.call("mirrorLayers","quick",[2,0,-1],"zh-CN").reason).toBe("invalid-selection");
    f.layers.find(l=>l.name==="B").threeDLayer=true;
    expect(f.call("mirrorLayers","quick",[0,0,-1],"zh-CN").reason).toBe("mirror2D");
    const failed=fixture("BD");installMirrorFixture(failed.comp,failed.layers,"helper");
    expect(failed.call("mirrorLayers","quick",[0,0,-1],"zh-CN").reason).toBe("mirrorFailed");
    expect(failed.names()).toBe("ABCDEF");
    expect(failed.layers.filter(l=>l.selected).map(l=>l.name)).toEqual(["B","D"]);
    expect(failed.undo).toEqual([1,0]);
  });
});

function installArrowMock(comp,layer){
  const original=layer.property;
  const route={propertyType:1,name:"路径",matchName:"ADBE Vector Shape",propertyIndex:1,propertyDepth:1,
    value:{vertices:[[0,0],[200,0]],closed:false}};
  const root=node("ADBE Root Vectors Group");
  function node(matchName){
    const items=[],properties={};
    return {matchName,name:matchName,propertyType:1,numKeys:0,value:0,canSetExpression:true,expressionEnabled:true,
      get numProperties(){return items.length;},
      setValue(value){this.value=value;},
      addProperty(id){const item=node(id);items.push(item);return item;},
      property(id){
        if(typeof id==="number")return items[id-1];
        return items.find(item=>item.name===id) || (properties[id]??=node(id));
      }};
  }
  layer.property=id=>id==="ADBE Root Vectors Group"?root:original(id);
  layer.selectedProperties=[route];
  comp.layers={addShape:()=>({
    name:"",property:id=>id==="ADBE Transform Group"?node(id):layer.property(id),
    remove(){},index:1
  })};
  return root;
}
function mockMotionEffects(layer){
  const list=[];
  const group={
    get numProperties(){return list.length;},
    canAddProperty:()=>true,
    property:index=>list[index-1],
    addProperty(matchName){
      const slider={value:0,setValue(v){this.value=v;}};
      const effect={name:"",matchName,slider,property:()=>slider,
        get propertyIndex(){return list.indexOf(effect)+1;},
        remove(){list.splice(list.indexOf(effect),1);}};
      list.push(effect);
      return effect;
    }
  };
  const original=layer.property;
  layer.property=id=>id==="ADBE Effect Parade"?group:original(id);
  return list;
}

describe("motion expressions",()=>{
  function targets(){
    const f=animationFixture();
    for(const l of f.comp.selectedLayers){
      const p=l.p;
      Object.assign(p,{value:40,canSetExpression:true,expression:""});
      Object.defineProperty(p,"expressionEnabled",{get:()=>!!p.expression});
    }
    const [a,b]=f.comp.selectedLayers.map(l=>l.p);
    return {...f,a,b,lists:f.comp.selectedLayers.map(mockMotionEffects)};
  }
  function scales(){
    const f=targets();
    for(const layer of f.comp.selectedLayers){
      const orig=layer.property;
      layer.property=id=>id==="ADBE Transform Group"?{property:()=>layer.p}:orig(id);
      Object.assign(layer.p,{matchName:"ADBE Scale",value:[100,100,100]});
      layer.p.data.length=0;
    }
    return f;
  }
  it("combines independent axes with a static spring and protects edited sources",()=>{
    const {call,comp,a,b,lists}=scales();
    comp.selectedLayers[0].threeDLayer=true;
    expect(call("separateDimensions").count).toBe(2);
    expect(lists.map(x=>x.length)).toEqual([3,2]);
    comp.selectedLayers[0].name="renamed";
    const apply=axis=>call("elasticScale",call("elasticScale").token,[2,30,4,axis]);
    expect(apply(3).reason).toBe("motionOutside");
    expect(apply(2).count).toBe(2);
    expect(apply(2).count).toBe(0);
    expect(call("separateDimensions").count).toBe(0);
    expect(lists.map(x=>x.length)).toEqual([7,6]);
    b.expression+=" // custom";
    expect(call("separateDimensions").reason).toBe("motionProtected");
    expect(call("elasticScale").reason).toBe("motionProtected");
    expect(a.expression).toContain("Nya Scale Z %");
  });
  it("restores both expressions and removes added sliders on the last layer failure",()=>{
    const {a,b,call,lists,undo}=scales();
    call("elasticScale",call("elasticScale").token,[2,20,5,1]);
    const old=[a.expression,b.expression];
    b.expressionError="forced";
    expect(call("separateDimensions").reason).toBe("motionFailed");
    expect([a.expression,b.expression]).toEqual(old);
    expect(lists.map(x=>x.length)).toEqual([4,4]);
    expect(undo).toEqual([1,0,1,0]);
  });
  it("preflights marker, range and interval limits before writes",()=>{
    const {call,undo}=targets();
    expect(call("markerTrigger").reason).toBe("markerMissing");
    for(const [key,values] of [["universalLoop",[1,3,0]],["universalLoop",[2,2,0]],["stepMotion",[1.5]]])
      expect(call(key,call(key).token,values).ok).toBe(false);
    expect(undo).toEqual([]);
  });
  it("evaluates generated timing expressions at boundaries, after moving a marker and after live edits",()=>{
    for(const key of ["universalLoop","stepMotion","markerTrigger"]){
      const {a,comp,call,lists}=targets(),markers={numKeys:1,key:()=>({time:2})};
      comp.selectedLayers=[comp.selectedLayers[0]];
      const layer=comp.selectedLayers[0],original=layer.property;
      layer.property=id=>id==="ADBE Marker"?markers:original(id);
      const params={universalLoop:[1,2,0],stepMotion:[5],markerTrigger:[1,5]}[key];
      expect(call(key,call(key).token,params).ok).toBe(true);
      const sample=time=>runInNewContext(a.expression,{numKeys:2,key:i=>({time:i-1}),value:100,time,
        valueAtTime:t=>t*100,thisComp:{frameDuration:.04},thisLayer:{marker:markers,effect:name=>()=>lists[0].find(e=>e.name===name).slider}});
      if(key==="universalLoop"){
        expect(sample(1.25)).toBeCloseTo(25);
        lists[0][2].slider.setValue(1);expect(sample(1.25)).toBeCloseTo(75);
      }else if(key==="stepMotion"){
        expect(sample(.39)).toBeCloseTo(20);expect(sample(.4)).toBeCloseTo(40);
      }else{
        expect(sample(2.7)).toBeCloseTo(50);markers.key=()=>({time:2.25});
        expect(sample(2.7)).toBeCloseTo(25);markers.numKeys=0;expect(sample(2.7)).toBe(100);
      }
    }
  });
  it("loops Z from the layer in point, independent of keys, phase and axis gains",()=>{
    const {a,comp,call,lists}=scales();
    comp.selectedLayers=[comp.selectedLayers[0]];
    comp.selectedLayers[0].threeDLayer=true;
    call("elasticScale",call("elasticScale").token,[2,30,0,3]);
    expect(call("separateDimensions").count).toBe(1);
    lists[0][4].slider.setValue(80);
    const sample=time=>Array.from(runInNewContext(a.expression,{numKeys:1,key:()=>({time:3}),value:[100,100,100],time,
      thisLayer:{inPoint:.5,effect:name=>()=>lists[0].find(e=>e.name===name).slider}}));
    expect(sample(.375)).toEqual([80,100,100]);
    expect(sample(.625)).toEqual([80,100,130]);
    expect(sample(20.625)).toEqual([80,100,130]);
    expect(sample(20.875)).toEqual([80,100,70]);
    lists[0][2].slider.setValue(-90);
    lists[0][3].slider.setValue(0);
    expect(sample(.5)).toEqual([56,70,100]);
  });
  it("upgrades only the original spring, restores controls on failure and keeps split axes",()=>{
    const {a,b,call,lists}=scales();
    const spring=()=>call("elasticScale");
    call("elasticScale",spring().token,[2,30,0,2],"zh-CN");
    call("separateDimensions");
    [a,b].forEach((p,i)=>{
      const fx=lists[i][2];
      fx.name=fx.name.replace("相位 °","衰减");
      fx.slider.value=4;
      p.expression=p.expression.replace("time-thisLayer.inPoint","time-(numKeys ? key(numKeys).time : thisLayer.inPoint)")
        .replace(/\+\(thisLayer.effect\(.*?\.value\)\*Math.PI\/180\)/,')*Math.exp(-dt*Math.max(0.1,thisLayer.effect("'+fx.name+'")(1).value))');
    });
    const original=[a.expression,b.expression];
    expect(spring().rows[0].prior).toEqual([2,30,0,2]);
    b.expressionError="forced";
    expect(call("elasticScale",spring().token,[2,30,0,2]).reason).toBe("motionFailed");
    expect([a.expression,b.expression]).toEqual(original);
    expect(lists[0][2].slider.value).toBe(4);
    b.expressionError="";
    b.expression+=" // edit";
    expect(spring().reason).toBe("motionProtected");
    b.expression=original[1];
    expect(call("elasticScale",spring().token,[2,30,0,2]).count).toBe(2);
    expect(a.expression).not.toContain("Math.exp");
    expect(lists[0][2].name).toContain("相位");
    expect(lists[0]).toHaveLength(6);
    expect(call("separateDimensions").count).toBe(0);
  });
  function graphic(key,params,text){
    const {comp,call,a,lists,undo}=targets(),layer=comp.selectedLayers[0],orig=layer.property;
    comp.selectedLayers=[layer];
    const isText=key==="typeMotion"||key==="numberMotion";
    Object.assign(a,{matchName:isText?"ADBE Text Document":"ADBE Opacity",value:80,valueAtTime:()=>({text})});
    layer.property=name=>["ADBE Transform Group","ADBE Text Properties"].includes(name)?{property:()=>a}:orig(name);
    const apply=values=>call(key,call(key).token,values,"en");
    expect(apply(params).count).toBe(1);
    expect(apply(params).count).toBe(0);
    const sample=frame=>runInNewContext(a.expression,{value:isText?text:80,time:1+frame/25,
      thisComp:{frameDuration:.04},thisLayer:{inPoint:1,outPoint:5,effect:name=>()=>lists[0].find(e=>e.name===name).slider}});
    return {sample,apply,call,a,controls:lists[0],undo};
  }
  it("types surrogate pairs intact, honors delay and removes the cursor at completion",()=>{
    const {sample,controls,call,a}=graphic("typeMotion",[2,1,1],"A🐱喵");
    expect(sample(0)).toBe("");expect(sample(1)).toBe("|");expect(sample(5)).toBe("A🐱|");
    controls[2].slider.value=2;expect(sample(5)).toBe("A🐱_");expect(sample(7)).toBe("A🐱喵");
    expect(call("numberMotion").reason).toBe("motionProtected");
    a.expression+=" // custom";expect(call("typeMotion").reason).toBe("motionProtected");
  });
  it("counts down with grouping, suffix and fractional precision without consuming punctuation",()=>{
    const {sample,apply,controls,call}=graphic("numberMotion",[2500,-100,50,2,1],"¥10,000.00, USD");
    expect(sample(0)).toBe("¥2,500.00, USD");expect(sample(25)).toBe("¥1,200.00, USD");
    expect(sample(60)).toBe("¥-100.00, USD");
    expect(apply([0,100,25,0,0]).count).toBe(1);
    expect(sample(50)).toBe("¥100, USD");expect(controls).toHaveLength(5);
    const token=call("numberMotion").token;
    controls[0].slider.numKeys=1;
    expect(call("numberMotion").reason).toBe("motionAnimated");
    expect(call("numberMotion",token,[0,1,2,0,0],"en").reason).toBe("motionAnimated");
    expect(sample(50)).toBe("¥100, USD");
  });
  it("multiplies original opacity at both layer edges with optional one-sided fades",()=>{
    const {sample,apply}=graphic("fadeMotion",[10,20]);
    expect(sample(5)).toBeCloseTo(40);expect(sample(90)).toBeCloseTo(40);
    expect(apply([0,20]).count).toBe(1);expect(sample(0)).toBe(80);
    expect(apply([0,0]).ok).toBe(false);
  });
  it("recovers opacity at blink count and continues at count zero",()=>{
    const {sample,apply}=graphic("blinkMotion",[2,2,25,50]);
    expect(sample(10)).toBe(20);expect(sample(35)).toBe(80);
    expect(apply([2,0,0,25]).count).toBe(1);expect(sample(98)).toBe(0);
  });
  it("preflights graphic targets and rolls back a failed arrow creation",()=>{
    const {comp,call,lists,undo}=targets(),layer=comp.selectedLayers[0];
    comp.selectedLayers=[layer];
    expect(call("arrowMotion").reason).toBe("arrowSelect");
    expect(call("typeMotion").reason).toBe("textSelect");
    const root=installArrowMock(comp,layer);
    const create=comp.layers.addShape,remove=vi.fn();
    comp.layers.addShape=()=>({...create(),remove});
    root.addProperty=()=>{throw Error("forced");};
    expect(call("arrowMotion",call("arrowMotion").token,[25,0,5,20,0,0]).reason).toBe("motionFailed");
    expect(remove).toHaveBeenCalledOnce();expect(lists[0]).toHaveLength(0);expect(undo).toEqual([1,0]);
  });
  function footage(){
    const f=targets();
    const remaps=f.comp.selectedLayers.map((l,i)=>{
      const original=l.property,remap={matchName:"ADBE Time Remapping",expression:"",expressionEnabled:true};
      Object.assign(l,{selectedProperties:[],stretch:100,inPoint:1,startTime:.5,outPoint:2+i,
        source:{hasVideo:true,duration:4,frameDuration:.04},timeRemapEnabled:false,canSetTimeRemapEnabled:true});
      l.property=id=>id===remap.matchName?remap:original(id);
      return remap;
    });
    const read=()=>f.call("universalLoop");
    return {...f,remaps,read,apply:(mode,token=read().token)=>f.call("universalLoop",token,[mode],"zh-CN")};
  }
  it("loops trimmed footage to comp end without sampling the exclusive out point",()=>{
    const {comp,read,apply,lists,remaps}=footage();
    expect(isToolReview(read())).toBe(true);
    expect(read().rows.map(r=>r.seconds)).toEqual([1,2]);
    expect(apply(0).count).toBe(2);
    expect(apply(0).count).toBe(0);
    expect(comp.selectedLayers.map(l=>l.outPoint)).toEqual([10,10]);
    const sample=time=>runInNewContext(remaps[0].expression,{time,thisLayer:{inPoint:1,effect:()=>()=>lists[0][0].slider}});
    expect(sample(1.96)).toBeCloseTo(1.46,5);
    expect(sample(2)).toBeCloseTo(.5,5);
    expect(sample(9.96)).toBeCloseTo(1.46,5);
    expect(apply(1).count).toBe(2);
    expect(sample(2)).toBeCloseTo(1.42,5);
    expect(lists[0]).toHaveLength(1);
    lists[0][0].slider.value=0;
    expect(read().rows[0].prior).toEqual([0]);
    comp.duration=15;
    expect(apply(0).count).toBe(2);
    expect(comp.selectedLayers[0].outPoint).toBe(15);
    remaps[1].expression+=" // edit";
    expect(read().reason).toBe("mediaProtected");
  });
  it("protects remaps, stills and stale selections and restores a partial batch",()=>{
    const {comp,read,apply,lists,remaps,undo}=footage();
    const [a,b]=comp.selectedLayers;
    const review=read();
    b.outPoint=2;
    expect(apply(0,review.token).reason).toBe("stale");
    b.timeRemapEnabled=true;
    expect(read().reason).toBe("mediaProtected");
    b.timeRemapEnabled=false;
    b.source.mainSource={isStill:true};
    expect(read().reason).toBe("mediaSelect");
    b.source.mainSource.isStill=false;
    expect(undo).toEqual([]);
    remaps[1].expressionError="forced";
    expect(apply(0).reason).toBe("motionFailed");
    expect([a.timeRemapEnabled,b.timeRemapEnabled,a.outPoint,b.outPoint]).toEqual([false,false,2,2]);
    expect(lists.map(list=>list.length)).toEqual([0,0]);
    expect(undo).toEqual([1,0]);
  });
  it("protects an existing leader expression and staggers by layer order, reusing each control",()=>{
    const {a,b,call,lists,comp,layers}=targets();
    const third=layers[2];
    Object.assign(third.p,{value:[20,10,30],canSetExpression:true,expression:"",expressionEnabled:true});
    const last=mockMotionEffects(third);
    comp.selectedLayers.unshift(third);
    a.expression="value+[4,5]";
    const preview=()=>call("followMotion");
    expect(preview().rows.find(r=>r.index===3).sourceOnly).toBe(true);
    expect(call("followMotion",preview().token,[1,3,100]).reason).toBe("followProtected");
    expect(call("followMotion",preview().token,[3,3,100]).count).toBe(2);
    expect(a.expression).toBe("value+[4,5]");
    expect(b.expression).toContain("valueAtTime");
    expect(lists[0]).toHaveLength(0);
    expect(preview().rows.map(r=>r.prior)).toEqual([[3,3,100],null,[3,6,100]]);
    expect(call("followMotion",preview().token,[3,5,80]).count).toBe(2);
    expect(last).toHaveLength(3);
    expect(preview().rows[2].prior).toEqual([3,10,80]);
    comp.selectedLayers=[third,layers[0]];
    expect(preview().reason).toBe("followCycle");
    comp.selectedLayers=[third];
    expect(preview().reason).toBe("followPair");
  });
  it("omits the axis control for scalar swing and reads the three adjustable parameters back",()=>{
    const {call,lists}=targets();
    const apply=()=>call("swingMotion",call("swingMotion").token,[1,20,-45,0]);
    expect(apply().count).toBe(2);
    expect(lists.map(l=>l.length)).toEqual([3,3]);
    expect(call("swingMotion").rows[0].prior).toEqual([1,20,-45,0]);
    expect(apply().count).toBe(0);
  });
  it("rejects malformed motion parameters before writing effects",()=>{
    for(const [key,params] of Object.entries({spinMotion:[90,2],swingMotion:[1,20,0,4],bounceMotion:[0,100,3],followMotion:[3,-1,50]})){
      const {call,lists}=targets();
      expect(call(key,call(key).token,params).reason).toBe("invalid-selection");
      expect(lists.flat()).toHaveLength(0);
    }
  });
  it("upgrades legacy parameters per target without replacing other sliders",()=>{
    const {a,b,call,lists,comp}=targets();
    a.expression="// NYAWORKS wiggle 5,17\nwiggle(5, 17);";
    b.expression="// NYAWORKS wiggle 2,33\nwiggle(2, 33);";
    const existing=comp.selectedLayers[0].property("ADBE Effect Parade").addProperty("ADBE Slider Control");
    existing.name="Nya 抖动 · Opacity · 幅度";
    const preview=call("wiggle");
    expect(preview.rows.map(r=>r.prior)).toEqual([[5,17],[2,33]]);
    expect(call("wiggle",preview.token,[5,17]).count).toBe(2);
    expect(lists[0].map(f=>f.slider.value)).toEqual([0,5,17]);
    expect(lists[1].map(f=>f.slider.value)).toEqual([2,33]);
    expect(a.expression).toContain("Opacity #2");
    expect(b.expression).toContain("thisLayer.effect");
  });
  it("reads direct edits, detects stale values, protects animated controls and reuses sliders",()=>{
    const {call,lists}=targets();
    const run=(v)=>call("overshoot",call("overshoot").token,v,"en");
    expect(run([3,18,5]).count).toBe(2);
    const old=call("overshoot");
    expect(old.rows[0].linked).toBe(true);
    expect(lists[0][1].name).toContain("Overshoot %");
    lists[0][1].slider.value=0;
    expect(call("overshoot",old.token,[3,44,5]).reason).toBe("stale");
    expect(call("overshoot").rows[0].prior).toEqual([3,0,5]);
    expect(run([3,25,4]).count).toBe(2);
    expect(lists[0].map(f=>f.slider.value)).toEqual([3,25,4]);
    lists[0][1].slider.numKeys=2;
    expect(call("overshoot").reason).toBe("motionAnimated");
    lists[0][1].remove();
    expect(call("overshoot").reason).toBe("motionMissing");
  });
  it("keeps existing controls intact if a later slider fails",()=>{
    const {call,lists}=targets();
    const apply=params=>call("wiggle",call("wiggle").token,params);
    expect(apply([5,20]).count).toBe(2);
    lists[1][1].slider.setValue=function(v){if(v===22)throw Error("write");this.value=v;};
    expect(apply([1,22]).reason).toBe("motionFailed");
    expect(lists.map(l=>l.map(f=>f.slider.value))).toEqual([[5,20],[5,20]]);
  });
  it("preserves support for layers without an effect parade",()=>{
    const {comp,call}=targets();
    comp.selectedLayers.forEach(l=>l.property=()=>null);
    const preview=call("wiggle");
    expect(preview.rows.every(row=>row.fixed)).toBe(true);
    expect(call("wiggle",preview.token,[3,4]).count).toBe(2);
    expect(call("wiggle").rows[0].prior).toEqual([3,4]);
  });
  it("checks every target and refuses stale, locked and nonnumeric properties",()=>{
    const {a,b,call,undo,comp}=targets();
    const {token}=call("overshoot");
    expect(call("overshoot",token,[2,10,0]).ok).toBe(false);
    b.data[0].v++;
    expect(call("overshoot",token,[2,10,5]).reason).toBe("stale");
    b.value={text:"caption"};
    expect(call("wiggle").reason).toBe("motionUnsupported");
    b.value=[20,10,3];
    comp.selectedLayers[1].locked=true;
    expect(call("wiggle").reason).toBe("locked");
    comp.selectedLayers[1].locked=false;
    b.data.length=0;
    expect(call("loopMotion").reason).toBe("motionKeys");
    expect(call("wiggle").ok).toBe(true);
    expect(a.expression).toBe("");
    expect(undo).toEqual([]);
  });
  it("updates only pristine same-tool expressions and protects manual changes",()=>{
    const {a,b,call,undo}=targets();
    const apply=params=>call("loopMotion",call("loopMotion").token,params);
    expect(apply([0]).count).toBe(2);
    expect(call("wiggle").reason).toBe("motionProtected");
    expect(apply([1]).count).toBe(2);
    expect(apply([1]).count).toBe(0);
    expect(a.expression).toContain("pingpong");
    b.expression+=" // edited";
    expect(call("loopMotion").reason).toBe("motionProtected");
    expect(undo).toEqual([1,0,1,0]);
  });
  it("rolls back previous properties after a failed write",()=>{
    const {a,b,call,undo,lists}=targets();
    Object.defineProperty(b,"expressionError",{get:()=>b.expression?"test failure":""});
    expect(call("wiggle",call("wiggle").token,[5,10]).reason).toBe("motionFailed");
    expect(a.expression).toBe("");
    expect(b.expression).toBe("");
    expect(lists).toEqual([[],[]]);
    expect(undo).toEqual([1,0]);
  });
});

describe("expression manager",()=>{
  const copy="transferExpressions", toggle="switchExpressions", remove="removeExpressions";
  function setup(){
    const f=animationFixture();
    f.comp.selectedLayers=f.layers.slice(0,3);
    const props=f.comp.selectedLayers.map((l,i)=>Object.assign(l.p,{canSetExpression:true,expression:["value+1","value+2",""][i],
      expressionEnabled:!i,propertyValueType:1}));
    const apply=(key,op,picks)=>f.call(key,f.call(key).token,op,picks);
    return {...f,apply,props};
  }
  it("keeps the source in the host, checks destinations and preserves keys",()=>{
    const {call,apply,props:[a,b,c],undo}=setup();
    expect(apply(copy,"copy",[0]).count).toBe(1);
    expect(apply(copy,"paste",[1,2]).ok).toBe(false);
    expect(undo).toEqual([]);
    expect(apply(copy,"paste",[2]).count).toBe(1);
    expect(c.expression).toBe(a.expression);
    expect(apply(copy,"replace",[1]).count).toBe(1);
    expect(b.expressionEnabled).toBe(true);
    expect(apply(remove,"remove",[1]).count).toBe(1);
    expect([b.expression,b.numKeys]).toEqual(["",2]);
    b.propertyValueType=2;
    expect(call(copy).rows[1].compatible).toBe(false);
    expect(apply(copy,"paste",[1]).ok).toBe(false);
  });
  it("restores the original mix even with no selection and skips edited code",()=>{
    const {comp,call,apply,props:[a,b]}=setup();
    const selected=comp.selectedLayers;
    expect(apply(toggle,"disable",[0,1]).count).toBe(1);
    comp.selectedLayers=[];
    b.expressionEnabled=true;
    expect(call(toggle).saved).toHaveLength(2);
    expect(apply(toggle,"restore",[0,1]).count).toBe(2);
    expect([a.expressionEnabled,b.expressionEnabled]).toEqual([true,false]);
    comp.selectedLayers=selected;
    apply(toggle,"disable",[0,1]);
    a.expression="other";
    expect(call(toggle).saved[0].invalid).toBe(true);
    expect(apply(toggle,"restore",[0,1]).count).toBe(0);
    expect(a.expressionEnabled).toBe(false);
    expect(call(toggle).saved).toEqual([]);
  });
  it("preserves the first mixed state across repeated switches and restores without selection",()=>{
    const {comp,call,apply,props:[a,b]}=setup();
    expect(call(toggle).saved).toEqual([]);
    expect(apply(toggle,"enable",[0,1]).count).toBe(1);
    expect(apply(toggle,"disable",[0,1]).count).toBe(2);
    expect(apply(toggle,"enable",[0,1]).count).toBe(2);
    comp.selectedLayers=[];
    const read=call(toggle);
    expect(read.rows).toEqual([]);
    expect(read.saved.map(r=>r.original)).toEqual([true,false]);
    expect(apply(toggle,"restore",[0,1]).count).toBe(1);
    expect([a.expressionEnabled,b.expressionEnabled]).toEqual([true,false]);
    expect(call(toggle).reason).toBe("exprEmpty");
  });
  it("accumulates newly selected properties and skips edited or missing originals",()=>{
    const {comp,call,apply,layers,props:[a,b]}=setup();
    comp.selectedLayers=[layers[0]];
    expect(apply(toggle,"disable",[0]).count).toBe(1);
    comp.selectedLayers=[layers[1]];
    expect(apply(toggle,"enable",[0]).count).toBe(1);
    expect(call(toggle).saved.map(r=>r.original)).toEqual([true,false]);
    a.expression="other";
    comp.selectedLayers=[];
    expect(call(toggle).saved[0].invalid).toBe(true);
    expect(apply(toggle,"restore",[0,1]).count).toBe(1);
    expect([a.expressionEnabled,b.expressionEnabled]).toEqual([false,false]);
    comp.selectedLayers=[layers[0]];
    apply(toggle,"enable",[0]);
    Object.defineProperty(a,"expression",{get(){throw Error("deleted");},configurable:true});
    comp.selectedLayers=[];
    expect(call(toggle).saved[0].invalid).toBe(true);
    expect(apply(toggle,"restore",[0]).count).toBe(0);
    expect(call(toggle).ok).toBe(false);
  });
  it("rejects partial restores, stale snapshots and locked recorded layers",()=>{
    const {comp,call,apply,layers,props:[a,b]}=setup();
    apply(toggle,"disable",[0,1]);
    expect(apply(toggle,"restore",[0]).reason).toBe("invalid-selection");
    const read=call(toggle);
    b.expressionEnabled=true;
    expect(call(toggle,read.token,"restore",[0,1]).reason).toBe("stale");
    comp.selectedLayers=[];layers[0].locked=true;
    expect(apply(toggle,"restore",[0,1]).reason).toBe("locked");
    expect(a.expressionEnabled).toBe(false);
    layers[0].locked=false;
    expect(apply(toggle,"restore",[0,1]).count).toBe(2);
  });
  it("rolls back failed switches without losing the first recorded state",()=>{
    const {apply,call,props:[a,b],undo}=setup();
    apply(toggle,"disable",[0,1]);
    Object.defineProperty(b,"expressionError",{get:()=>b.expressionEnabled?"failure":""});
    expect(apply(toggle,"enable",[0,1]).reason).toBe("exprFailed");
    expect([a.expressionEnabled,b.expressionEnabled]).toEqual([false,false]);
    expect(call(toggle).saved.map(r=>r.original)).toEqual([true,false]);
    expect(apply(toggle,"restore",[0,1]).count).toBe(1);
    expect(undo).toEqual([1,0,1,0,1,0]);
  });
  it("rejects stale, locked, repeated and out-of-range rows",()=>{
    const {call,apply,layers,props,undo}=setup();
    const preview=call(remove);
    props[0].expression="new";
    expect(call(remove,preview.token,"remove",[0]).reason).toBe("stale");
    for(const picks of [[1,0],[1,1],[2],[],[-1]])expect(apply(remove,"remove",picks).ok).toBe(false);
    layers[1].locked=true;
    expect(call(toggle).reason).toBe("locked");
    expect(undo).toEqual([]);
  });
  it("rolls back a partial paste if the target cannot evaluate the code",()=>{
    const {apply,props:[,b,c],undo}=setup();
    apply(copy,"copy",[0]);
    c.expressionError="missing effect";
    expect(apply(copy,"replace",[1,2]).reason).toBe("exprFailed");
    expect([b.expression,b.expressionEnabled,c.expression,c.expressionEnabled]).toEqual(["value+2",false,"",false]);
    expect(undo).toEqual([1,0]);
  });
});
