import {describe,it,expect} from "vitest";
import {expressionHost} from "./fixtures/expressionHost";
import {executeLayerTool} from "../src/actions/layerTools";
import {cleanupMasks,validCleanupReview} from "../src/actions/cleanup";

function setup(){
  const f=expressionHost();
  const {a,b,p,q}=f;
  const fx=a.property("ADBE Effect Parade");
  fx.addProperty("ADBE Slider Control").name="Control";fx.addProperty("ADBE Fill").name="Fill";
  p.expression="value + 1";
  for(const t of [0,1,2])p.setValueAtTime(t,20*t);
  p.setSelectedAtKey(2,true);
  q.expression="value";
  const rotation=a.add("ADBE Rotate Z",45);
  const prop=a.property,root=prop(1),lookup=root.property;
  root.property=n=>typeof n==="string"?a.props.find(v=>v.matchName===n):lookup(n);
  const masks=[{name:"A"},{name:"B",locked:true},{name:"C"}];
  masks.forEach(m=>m.remove=()=>masks.splice(masks.indexOf(m),1));
  const mask={get numProperties(){return masks.length;},property:n=>masks[n-1]};
  const marker={numKeys:2,keyTime:i=>i,keyValue:i=>({comment:"Marker "+i}),removeKey(){this.numKeys--;}};
  a.property=n=>n==="ADBE Transform Group"?root:n==="ADBE Mask Parade"?mask:n==="ADBE Marker"?marker:prop(n);
  const read=(key,mask=cleanupMasks[key],selectedOnly=key==="removeKeys",fields=31)=>f.call(key,{op:"scan",mask,fields,selectedOnly});
  const write=(r,change={})=>f.call(r.key,{op:"apply",token:r.token,total:r.total,confirm:true,...change});
  return {...f,read,write,rotation,marker,masks,fx};
}
describe("cleanup review and execution",()=>{
  it.each([["removeEffects",2],["removeKeys",3],["removeMasks",2],["removeMarkers",2],["resetTransforms",1]])("runs %s with one CEP call and one undo group",async(key,count)=>{
    const f=setup(),scripts=[];
    f.a.props.forEach(p=>p.selected=false);
    const result=await executeLayerTool(key,undefined,{__adobe_cep__:{evalScript(script,cb){
      scripts.push(script);
      cb(f.host.runLayerTool(...JSON.parse("["+script.slice(script.indexOf("(")+1,-1)+"]")));
    }}});
    expect(result).toMatchObject({success:true,data:{count}});
    expect(scripts).toHaveLength(1);expect(f.undo).toEqual([1,0]);
    expect(f.p.expression).toBe("value + 1");expect(f.p.numKeys).toBe(key==="removeKeys"?0:3);
    expect(f.marker.numKeys).toBe(key==="removeMarkers"?0:2);
    expect(f.fx.numProperties).toBe(key==="removeEffects"?0:2);
    expect(f.masks.map(m=>m.name)).toEqual(key==="removeMasks"?["B"]:["A","B","C"]);
    expect(f.rotation.value).toBe(key==="resetTransforms"?0:45);
  });
  it("ignores incidental property selections and protects other layers and locked layers",()=>{
    const f=setup();f.q.setValueAtTime(0,[10,20,30]);f.b.locked=true;
    f.rotation.setValueAtTime(0,40);f.rotation.selected=false;
    const c=f.layer(3);c.selected=false;const other=c.add();other.setValueAtTime(0,30);
    expect(f.call("removeKeys",{op:"quick"})).toMatchObject({count:4,skipped:1});
    expect(f.q.numKeys).toBe(1);expect(other.numKeys).toBe(1);
    expect(f.call("removeKeys",{op:"quick"}).count).toBe(0);expect(f.undo).toEqual([1,0]);
  });
  it("forbids immediate batch cleanup, spoofed masks and empty layer selection",()=>{
    const f=setup();
    expect(f.call("batchCleanup",{op:"quick"}).ok).toBe(false);
    expect(f.call("removeEffects",{op:"quick",mask:63}).ok).toBe(false);
    f.a.selected=f.b.selected=false;
    expect(f.call("removeKeys",{op:"quick"}).ok).toBe(false);expect(f.undo).toEqual([]);
  });
  it("keeps three explicit key scopes in optional preview",()=>{
    const f=setup();f.rotation.setValueAtTime(1,35);f.rotation.selected=false;
    const scan=(propertiesOnly,selectedOnly)=>f.call("removeKeys",{op:"scan",mask:2,fields:31,propertiesOnly,selectedOnly});
    expect(scan(false,false).total).toBe(4);expect(scan(true,false).total).toBe(3);
    expect(scan(true,true).total).toBe(1);expect(scan(false,true).ok).toBe(false);
    expect(f.undo).toEqual([]);
  });
  it("does not write on scan or empty batch, and validates counts from the bridge",()=>{
    const f=setup(),r=f.read("batchCleanup");
    expect(validCleanupReview(r)).toBe(true);expect(r.total).toBe(0);
    expect(validCleanupReview({...r,total:1})).toBe(false);
    expect(f.write(r).ok).toBe(false);expect(f.undo).toEqual([]);
  });
  it("requires consent, correct scope and exact count",()=>{
    const f=setup();
    expect(f.read("removeMasks",63).ok).toBe(false);
    expect(f.write(f.read("removeEffects"),{confirm:false}).ok).toBe(false);
    expect(f.write(f.read("removeEffects"),{total:1}).ok).toBe(false);
    expect(f.fx.numProperties).toBe(2);expect(f.undo).toEqual([]);
  });
  it("removes only selected keys and samples pre-expression value when removing the rest",()=>{
    const f=setup(),r=f.read("removeKeys");
    expect(f.write(r).count).toBe(1);expect(f.p.data.map(k=>k.t)).toEqual([0,2]);
    f.p.valueAtTime=(_t,pre)=>pre?42:43;
    expect(f.write(f.read("removeKeys",2,false)).count).toBe(2);
    expect(f.p.value).toBe(42);expect(f.p.expression).toBe("value + 1");
    expect(f.p.numKeys).toBe(0);
  });
  it.each(["time","name","selection","lock","keys","revision"])("rejects stale %s before starting undo",kind=>{
    const f=setup(),r=f.read("removeKeys");
    if(kind==="time")f.comp.time++;
    if(kind==="name")f.a.name+=" changed";
    if(kind==="selection")f.b.selected=false;
    if(kind==="lock")f.a.locked=true;
    if(kind==="keys")f.p.setSelectedAtKey(3,true);
    if(kind==="revision")f.app.project.revision=1;
    expect(f.write(r).reason).toBe("stale");expect(f.undo).toEqual([]);
  });
  it("skips locked layers and masks, processes one undo group and refuses replay",()=>{
    const f=setup();f.b.locked=true;
    const r=f.read("batchCleanup",63);
    expect(r.rows[1]).toMatchObject({locked:true,items:[]});
    expect(f.write(r)).toMatchObject({ok:true,count:11});
    expect(f.undo).toEqual([1,0]);expect(f.write(r).reason).toBe("stale");
    expect(f.fx.numProperties).toBe(0);expect(f.masks.map(m=>m.name)).toEqual(["B"]);expect(f.marker.numKeys).toBe(0);
    expect(f.rotation.value).toBe(0);expect(f.p.numKeys).toBe(0);expect(f.p.expression).toBe("");expect(f.q.expression).toBe("value");
  });
  it("only resets chosen static 2D fields and leaves animation intact",()=>{
    const f=setup();
    f.a.add("ADBE Scale",[100,100,100]);
    expect(f.read("resetTransforms",16,false,20).total).toBe(0);
    expect(f.write(f.read("resetTransforms",16,false,24)).count).toBe(1);
    expect(f.p.numKeys).toBe(3);expect(f.q.expression).toBe("value");
  });
  it("ends the undo group and reports interruption on a failed write",()=>{
    const f=setup();f.marker.removeKey=()=>{throw Error("write");};
    expect(f.write(f.read("removeMarkers")).reason).toBe("partial");expect(f.undo).toEqual([1,0]);
  });
  it("round trips through the CEP adapter and blocks out-of-scope requests",async()=>{
    const f=setup(),scripts=[];
    const env={__adobe_cep__:{evalScript(script,cb){
      scripts.push(script);
      const args=JSON.parse("["+script.slice(script.indexOf("(")+1,-1)+"]");
      cb(f.host.runLayerTool(...args));
    }}};
    const run=cleanup=>executeLayerTool("removeEffects",cleanup && {cleanup},env);
    expect((await run({op:"scan",mask:63,fields:31,selectedOnly:false})).success).toBe(false);
    const {data}=await run({op:"scan",mask:1,fields:31,selectedOnly:false,propertiesOnly:false});
    expect(validCleanupReview(data)).toBe(true);
    expect((await run({op:"apply",token:data.token,total:2,confirm:true})).success).toBe(true);
    expect(scripts).toHaveLength(2);expect(f.fx.numProperties).toBe(0);
  });
});

describe("layer-wide expression removal",()=>{
  it("clears active and disabled expressions in one dispatch without selecting any property",async()=>{
    const f=expressionHost(),calls=[];
    f.p.expression="value+1";f.q.expression="value";f.q.expressionEnabled=false;
    f.p.selected=f.q.selected=false;f.p.setValueAtTime(.5,43);
    const c=f.layer(3);c.locked=true;const keep=c.add("ADBE Rotate Z",15,"value");
    const d=f.layer(4);d.selected=false;const other=d.add("ADBE Opacity",10,"value-1");
    const env={__adobe_cep__:{evalScript(s,cb){
      calls.push(s);
      cb(f.host.runLayerTool(...JSON.parse("["+s.slice(s.indexOf("(")+1,-1)+"]")));
    }}};
    expect(await executeLayerTool("removeExpressions",undefined,env)).toMatchObject({success:true,data:{count:2,skipped:1}});
    expect(calls).toHaveLength(1);expect(f.undo).toEqual([1,0]);
    expect([f.p.expression,f.q.expression,keep.expression,other.expression]).toEqual(["","","value","value-1"]);
    expect(f.p.numKeys).toBe(1);
    expect(await executeLayerTool("removeExpressions",undefined,env)).toMatchObject({success:true,data:{count:0}});
    expect(f.undo).toEqual([1,0]);
  });
  it("restores original expressions after a later write error",()=>{
    const f=expressionHost();f.p.expression="value+2";f.p.expressionEnabled=false;
    f.b.add("ADBE Rotate Z",30,"value-1").failWrite=true;
    expect(JSON.parse(f.host.runLayerTool("removeExpressions","quick")).ok).toBe(false);
    expect(f.p.expression).toBe("value+2");expect(f.p.expressionEnabled).toBe(false);
    expect(f.undo).toEqual([1,0]);
  });
  it("guards optional picks when the layer selection changes",()=>{
    const f=expressionHost();f.p.expression="value";f.p.selected=false;
    const preview=f.call("removeExpressions");
    expect(preview.rows).toHaveLength(1);f.b.selected=false;
    expect(JSON.parse(f.host.runLayerTool("removeExpressions",preview.token,"remove",[0])).reason).toBe("stale");
    expect(f.p.expression).toBe("value");expect(f.undo).toEqual([]);
  });
});
