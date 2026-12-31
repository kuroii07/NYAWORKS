import {it,expect} from "vitest";
import {expressionHost} from "./fixtures/expressionHost";
import {validCompResult} from "../src/actions/compositions";
import {placement,standard,validLabel,validSize} from "../src/compSize/model";

const wide=standard[0],vertical={...standard[1],label:"Portrait"};
function fixture(){
  const {host,app,comp,undo,a,b,p}=expressionHost();
  const project=app.project;
  Object.assign(project,{revision:50,selection:[comp],numItems:1,item:()=>comp});
  Object.assign(comp,{width:1920,height:1080,pixelAspect:1});
  b.threeDLayer=false;
  for(const l of [a,b])Object.assign(l,{parent:null,setParentWithJump(parent){this.parent=parent;}});
  let removed=false;
  const attrs={};
  comp.layers={addShape:()=>({moveToEnd(){},remove(){removed=true;},property:()=>({property:k=>({
    setValue(v){attrs[k]=v;},get value(){return attrs[k];}
  })})})};
  const call=(req={})=>JSON.parse(host.runComposition("compSize",JSON.stringify(req)));
  const info=call();
  const apply=(changes={})=>call({op:"resize",token:info.token,mode:"fit",anchor:4,sizes:[vertical],original:true,...changes});
  return {call,info,apply,comp,project,undo,a,b,p,attrs,removed:()=>removed};
}
it("checks dimensions and preset labels",()=>{
  expect(standard).toHaveLength(6);
  expect(standard.every(validSize)).toBe(true);
  for(const width of [-1,0,3,4.1,NaN,Infinity,30001,"800"])expect(validSize({width,height:500})).toBe(false);
  for(const s of ["","  ","a/b","foo:bar","x".repeat(41)])expect(validLabel(s)).toBe(false);
});
it("rejects malformed size reviews and selections changed after preview",()=>{
  const {info,apply,project,undo}=fixture();
  expect(validCompResult(info)).toBe(true);
  expect(validCompResult({...info,rows:[]})).toBe(false);
  expect(validCompResult({...info,media:{width:20,height:0}})).toBe(false);
  project.revision++;
  expect(apply().reason).toBe("stale");
  expect(undo).toEqual([]);
});
it("validates the complete operation before writing",()=>{
  const {apply,undo}=fixture();
  for(const options of [{anchor:9},{anchor:1.5},{sizes:[]},{mode:"stretch"},{original:1},{sizes:[vertical,vertical]},
    {sizes:[vertical,{...wide,label:"Wide"}]},{original:false,sizes:[vertical,{...wide,width:30001,label:"Wide"}]}])
    expect(apply(options).ok).toBe(false);
  expect(undo).toEqual([]);
});
it("renews the size review after edits and rejects replay or stale state",()=>{
  const {apply,comp,project,undo}=fixture();
  const first=apply();
  expect(validCompResult(first)).toBe(true);
  expect(first.next.rows[0]).toMatchObject({id:comp.id,width:1080,height:1920});
  expect(apply().reason).toBe("stale");
  expect(apply({token:first.next.token}).reason).toBe("same");
  const next=apply({token:first.next.token,sizes:[{width:1080,height:1080,label:"Square"}]});
  expect(next.next.rows[0]).toMatchObject({width:1080,height:1080});
  project.revision++;
  expect(apply({token:next.next.token}).reason).toBe("stale");
  expect(undo).toEqual([1,0,1,0]);
});
for(const mode of ["fit","fill","canvas"])it("matches the "+mode+" preview for all nine positions",()=>{
  for(let anchor=0;anchor<9;anchor++){
    const {apply,attrs,undo,comp,a,b}=fixture();
    b.parent=a;a.locked=true;
    const box=placement(wide,vertical,mode,anchor);
    expect(apply({anchor,mode}).ok).toBe(true);
    expect([comp.width,comp.height]).toEqual([1080,1920]);
    if(box.scale!==1 || box.x || box.y){
      expect(attrs["ADBE Position"]).toEqual([box.x,box.y]);
      expect(attrs["ADBE Scale"]).toEqual([box.scale*100,box.scale*100]);
    }else expect(a.parent).toBeNull();
    expect(b.parent).toBe(a);expect(a.locked).toBe(true);
    expect(undo).toEqual([1,0]);
  }
});
it("rejects dependent expressions and 3D in the host",()=>{
  const {call,p,b,undo}=fixture();
  p.expression="thisComp.width/2";
  expect(call().rows[0].blocked).toBe("sizeExpression");
  p.expression="";b.threeDLayer=true;
  const info=call();
  expect(call({op:"resize",token:info.token,mode:"fill",anchor:5,sizes:[vertical],original:false}).reason).toBe("size3d");
  expect(undo).toEqual([]);
});
it("restores original parents and lock flags if a later layer rejects parenting",()=>{
  const {apply,undo,comp,a,b,removed}=fixture();
  b.setParentWithJump=()=>{throw Error("unavailable")};a.locked=true;
  expect(apply().reason).toBe("failed");
  expect(a.parent).toBeNull();expect(a.locked).toBe(true);
  expect(comp.width).toBe(1920);expect(removed()).toBe(true);expect(undo).toEqual([1,0]);
});
