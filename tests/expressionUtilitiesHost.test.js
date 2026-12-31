import {describe,it,expect} from "vitest";
import {expressionHost} from "./fixtures/expressionHost";
import {validUtilityReview} from "../src/expressions/types";

describe("expression library host",()=>{
 it("browses without a composition and reads full code without mutating it",()=>{
   const f=expressionHost();f.p.expression="value; // "+"x".repeat(700);f.p.expressionEnabled=false;
   const r=f.scan();expect(validUtilityReview(r)).toBe(true);expect(r.rows[0].code.length).toBeGreaterThan(700);expect(f.p.expressionEnabled).toBe(false);expect(f.undo).toEqual([]);
   f.app.project.activeItem=null;expect(f.scan()).toMatchObject({ok:true,rows:[],compName:""});
 });
 it("protects existing expressions and applies checked mixed 2D / 3D properties in one undo group",()=>{
   const f=expressionHost();f.p.expression="value+1";const r=f.scan();
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0,1],code:"value+2"}).reason).toBe("protected");
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0,1],code:"value+2",overwrite:true})).toMatchObject({ok:true,notice:"applied"});
   expect(f.q.expression).toBe("value+2");expect(f.undo).toEqual([1,0]);
 });
 it("rejects stale code, replacement property identity, wrong types and invalid picks",()=>{
   const f=expressionHost();const r=f.scan();f.p.expression="changed";
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0],code:"value"}).reason).toBe("stale");
   const s=f.scan();expect(f.apply("expressionLibrary",s,{op:"apply",picks:[1,0],code:"value"}).reason).toBe("invalid-selection");
   expect(f.apply("expressionLibrary",s,{op:"apply",picks:[1],code:"value",expectedType:"text"}).reason).toBe("protected");
   expect(f.apply("expressionLibrary",s,{op:"apply",picks:[1],template:"breath"}).reason).toBe("protected");
 });
 it("rolls back every target and added effect when later evaluation fails",()=>{
   const f=expressionHost();f.q.failWrite=true;const r=f.scan();
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0,1],template:"wiggle"}).ok).toBe(false);
   expect([f.p.expression,f.q.expression]).toEqual(["",""]);expect(f.a.effects).toHaveLength(0);expect(f.b.effects).toHaveLength(0);
 });
 it.each(["cycle","pingpong","offset","wiggle","random","sine","breath","spin","delay","step","fade","counter"])("builds %s with supported targets and live controls",template=>{
   const f=expressionHost();f.b.selected=false;
   if(template==="breath")Object.assign(f.p,{matchName:"ADBE Scale"});
   if(template==="spin")Object.assign(f.p,{matchName:"ADBE Rotate Z"});
   if(template==="counter")Object.assign(f.p,{matchName:"ADBE Text Document"});
   if(["cycle","pingpong","offset"].includes(template)){f.p.setValueAtTime(0,0);f.p.setValueAtTime(1,100);}
   const result=f.apply("expressionLibrary",f.scan(),{op:"apply",picks:[0],template,language:"zh-CN"});
   expect(result.ok).toBe(true);expect(f.p.expression.length).toBeGreaterThan(20);
   if(!["offset"].includes(template))expect(f.a.effects.length).toBeGreaterThan(0);
 });
});
describe("expression diagnostics and repairs",()=>{
 it("scans recursively in the explicit current comp, including locked and disabled expressions",()=>{
   const f=expressionHost();f.p.expression="value；";f.q.expression="missing";f.b.locked=true;f.b.selected=false;
   const r=f.scan("repairExpressions","comp");expect(r.rows).toHaveLength(2);expect(r.scope).toBe("comp");expect(r.rows[1].locked).toBe(true);expect(f.undo).toEqual([]);
 });
 it("reviews punctuation fixes, preserves comments and string contents, and preserves enabled state",()=>{
   const f=expressionHost();f.b.selected=false;f.p.expression='var s="，"; // ，\nvalue；';f.p.expressionEnabled=false;
   const r=f.scan("repairExpressions");expect(r.rows[0].candidate).toBe('var s="，"; // ，\nvalue;');
   const done=f.apply("repairExpressions",r,{op:"repair",picks:[0]});expect(done.rows[0].status).toBe("repaired");expect(f.p.expressionEnabled).toBe(false);
 });
 it("keeps regex literals, escaped strings and template strings untouched",()=>{
   const f=expressionHost();f.b.selected=false;
   for(const code of ['var r=/[；]/; value；','var s='+String.fromCharCode(96)+'；'+String.fromCharCode(96)+';value；']){
     f.p.expression=code;const r=f.scan("repairExpressions");expect(r.rows[0].candidate).toBe(null);
   }
 });
 it("normalizes only a verified unique effect control reference",()=>{
   const f=expressionHost();f.b.selected=false;const fx=f.a.property("ADBE Effect Parade").addProperty("ADBE Slider Control");fx.name="Amount";
   f.p.expression='effect("Amount")("滑块") + missing';
   let r=f.scan("repairExpressions");expect(r.rows[0].candidate).toBe('effect("Amount")(1) + missing');
   const next=f.a.property("ADBE Effect Parade").addProperty("ADBE Slider Control");next.name="Amount";
   r=f.scan("repairExpressions");expect(r.rows[0].candidate).toBe(null);
 });
 it("restores the full original code when a candidate still fails",()=>{
   const f=expressionHost();f.b.selected=false;f.p.expression="value； missing";const original=f.p.expression;
   const r=f.scan("repairExpressions"),result=f.apply("repairExpressions",r,{op:"repair",picks:[0]});
   expect(result.rows[0].status).toBe("failed");expect(f.p.expression).toBe(original);expect(f.p.expressionEnabled).toBe(true);
 });
 it("locates a concrete property and never modifies code or undo state",()=>{
   const f=expressionHost();f.q.expression="missing";const r=f.scan("locateExpressions");
   expect(f.apply("locateExpressions",r,{op:"locate",picks:[0]})).toMatchObject({ok:true,count:1});
   expect(f.a.selected).toBe(false);expect(f.b.selected).toBe(true);expect(f.q.selected).toBe(true);expect(f.undo).toEqual([]);
 });
});
describe("bake and path focus",()=>{
 it("samples an inclusive end frame, keeps outside keys and restores original source and keys",()=>{
   const f=expressionHost();f.b.selected=false;f.p.expression="value";
   f.p.setValueAtTime(0,1);f.p.setValueAtTime(.12,2);f.p.setValueAtTime(3,99);
   const before=f.p.data.map(k=>({...k}));const r=f.scan("bakeExpressions");
   const result=f.apply("bakeExpressions",r,{op:"bake",picks:[0],start:0,end:10,step:3});
   expect(result).toMatchObject({ok:true,recoverable:1,notice:"baked"});expect(f.p.expression).toBe("value");expect(f.p.expressionEnabled).toBe(false);
   expect(f.p.data.map(k=>k.t)).toEqual([0,.12,.24,.36,.4,3]);
   expect(f.apply("bakeExpressions",result,{op:"restore"})).toMatchObject({ok:true,recoverable:0,notice:"restored"});
   expect(f.p.data.map(k=>[k.t,k.v])).toEqual(before.map(k=>[k.t,k.v]));expect(f.p.expressionEnabled).toBe(true);
 });
 it("protects recovery from later key edits and rejects disabled expressions and oversized ranges",()=>{
   const f=expressionHost();f.b.selected=false;f.p.expression="value";let r=f.scan("bakeExpressions");
   expect(f.apply("bakeExpressions",r,{op:"bake",picks:[0],start:0,end:100,step:1}).ok).toBe(false);
   r=f.apply("bakeExpressions",r,{op:"bake",picks:[0],start:0,end:10,step:1});
   f.p.setValueAtTime(.2,222);expect(f.apply("bakeExpressions",r,{op:"restore"}).reason).toBe("stale");
   r=f.scan("bakeExpressions");expect(f.apply("bakeExpressions",r,{op:"bake",picks:[0],start:0,end:10,step:1}).reason).toBe("protected");
 });
 it("restores keys and expression after a later bake target fails",()=>{
   const f=expressionHost();f.p.expression="value";f.q.expression="value";f.q.failKey=true;
   const r=f.scan("bakeExpressions");expect(f.apply("bakeExpressions",r,{op:"bake",picks:[0,1],start:0,end:10,step:1}).ok).toBe(false);
   expect(f.p.numKeys).toBe(0);expect(f.p.expressionEnabled).toBe(true);expect(f.q.numKeys).toBe(0);
 });
 it("focuses only selected paths and restores selection without touching visibility or solo",()=>{
   const f=expressionHost();const before=f.layers.map(l=>[l.selected,l.enabled,l.solo]);
   expect(f.call("isolatePaths")).toMatchObject({ok:true,notice:"focused"});expect(f.a.selected).toBe(false);expect(f.b.selected).toBe(true);
   expect(f.call("isolatePaths")).toMatchObject({ok:true,notice:"restored"});expect(f.layers.map(l=>[l.selected,l.enabled,l.solo])).toEqual(before);
 });
});

it("rejects malformed host results before rendering",()=>{
 const r=expressionHost().scan();
 for(const data of [{notice:"unknown"},{maxFrame:-1},{sampleTimes:["1"]},{rows:[{...r.rows[0],keys:-1}]},{rows:[{...r.rows[0],status:"unknown"}]}])expect(validUtilityReview({...r,...data})).toBe(false);
});

describe("live expression targets",()=>{
 it("tracks changes to key count and expression code without sampling or invalidating an unchanged review",()=>{
   const f=expressionHost();f.b.selected=false;f.p.expression="value";
   const sync=r=>f.call("expressionLibrary",{op:"sync",token:r.token});
   const r=f.scan();
   f.p.valueAtTime=(_time,pre)=>{if(!pre)throw Error("unexpected evaluation");return 1;};
   expect(sync(r)).toEqual({ok:true,unchanged:true,token:r.token});
   f.p.setValueAtTime(0,1);f.p.setValueAtTime(1,2);
   const keyed=sync(r);expect(keyed.rows[0].keys).toBe(2);
   f.p.expression="value+5";const changed=sync(keyed);
   expect(changed.rows[0].code).toBe("value+5");
   f.app.project.activeItem=null;const empty=sync(changed);
   expect(empty.rows).toHaveLength(0);expect(sync(empty).unchanged).toBe(true);
   f.app.project.activeItem=f.comp;expect(sync(empty).rows).toHaveLength(1);
   expect(f.undo).toEqual([]);
 });
 it("rejects a changed selection before any write even when its former property is intact",()=>{
   const f=expressionHost(),r=f.scan();
   f.a.selected=false;
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0],template:"wiggle"}).reason).toBe("stale");
   expect(f.undo).toEqual([]);expect(f.p.expression).toBe("");
 });
 it("matches only allowed templates on layers and never adds automatic targets to explicit picks",()=>{
   const f=expressionHost();f.p.selected=false;f.q.selected=false;
   const scale=f.a.add("ADBE Scale",[100,100]);scale.selected=false;
   const rot=f.b.add("ADBE Rotate Z",0);rot.selected=false;
   const r=f.scan();expect(validUtilityReview(r)).toBe(true);
   expect(r.rows.map(x=>x.autoFor)).toEqual(["breath","fade","spin"]);
   for(const extra of [{template:"wiggle"},{code:"value"},{template:"spin"}])
     expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0],...extra}).reason).toBe("protected");
   expect(f.apply("expressionLibrary",r,{op:"apply",picks:[0],template:"breath"}).ok).toBe(true);
   expect(scale.expression).toContain("breath");expect(rot.expression).toBe("");
   f.q.selected=true;const next=f.scan();
   expect(next.layerOnly).toBe(false);expect(next.rows).toHaveLength(1);expect(next.rows[0].matchName).toBe("ADBE Position");
 });
});
