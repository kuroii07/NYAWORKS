import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {it,expect,describe} from "vitest";
import {selectionKinds,isLockCommand} from "../src/actions/definitions/selectionActions";
const source=readFileSync("public/host/index.jsx","utf8");
class CompItem {}
class FootageItem {}
class SolidSource {}
function fixture(){
  const comp=new CompItem();
  const layers=Array.from({length:8},(_,i)=>({
    id:i+101, name:"Same name", index:i+1, selected:false, enabled:true, locked:false, threeDLayer:false,
    label:i%2, property:()=>null, inPoint:0, outPoint:3, parent:null,
  }));
  Object.assign(comp,{id:77,name:"Comp",numLayers:layers.length,layer:i=>layers[i-1],time:1,workAreaStart:1,workAreaDuration:1});
  const [a,b,c,d,e,f,g,h]=layers;
  a.matchName="ADBE Text Layer";b.matchName="ADBE Vector Layer";
  const solid=Object.assign(new FootageItem(),{mainSource:new SolidSource(),id:1});
  c.source=d.source=e.source=solid;d.nullLayer=true;e.adjustmentLayer=true;
  f.source=new CompItem();g.matchName="ADBE Camera Layer";h.matchName="ADBE Light Layer";
  a.parent=b.parent=d;d.parent=g;
  const app={project:{activeItem:comp},groups:[],beginUndoGroup(){this.groups.push("begin")},endUndoGroup(){this.groups.push("end")}};
  const $={global:{JSON}};
  runInNewContext(source,{$,app,CompItem,FootageItem,SolidSource,PropertyType:{PROPERTY:1}});
  return {layers,app,lock:(...args)=>JSON.parse($.global.NYAWORKS.runLayerLocks(...args)),call:(kind,mode="replace")=>JSON.parse($.global.NYAWORKS.runLayerSelection(kind,mode)),
    ids:()=>layers.filter(l=>l.selected).map(l=>l.index)};
}
describe("layer selection host",()=>{
  it.each(["text","shape","solid","null","adjustment","precomp","camera","light"].map((k,i)=>[k,i+1]))("selects %s exclusively",(kind,id)=>{
    const f=fixture();expect(f.call(kind)).toEqual({ok:true,count:1});expect(f.ids()).toEqual([id]);
  });
  it("preserves locked layers and missing matches, supports all combinations",()=>{
    const f=fixture();f.layers[7].locked=true;
    f.call("text");f.call("shape","add");expect(f.ids()).toEqual([1,2]);
    expect(f.call("solid","filter").reason).toBe("no-match");expect(f.ids()).toEqual([1,2]);
    f.call("shape","remove");expect(f.ids()).toEqual([1]);
    f.call("invert");expect(f.ids()).toEqual([2,3,4,5,6,7]);
    f.call("adjustment","filter");expect(f.ids()).toEqual([5]);
    f.call("all");expect(f.ids()).toHaveLength(7);
    f.call("clear");expect(f.ids()).toEqual([]);
    expect(f.call("image","filter").reason).toBe("no-selected-layer");
  });
  it.each([["family",[1,2,4,7]],["siblings",[2]],["ancestors",[4,7]],["parent",[4]],["label",[1,3,5,7]]])("resolves %s",(kind,expected)=>{
    const f=fixture();f.call("text");f.call(kind);expect(f.ids()).toEqual(expected);
  });
  it("traverses descendants and rejects incomplete locked families",()=>{
    const f=fixture();f.call("camera");f.call("descendants");expect(f.ids()).toEqual([1,2,4]);
    f.layers[6].locked=true;expect(f.call("family").reason).toBe("family-locked");expect(f.ids()).toEqual([1,2,4]);
  });
  it("checks in/out points as a half-open interval and handles source groups",()=>{
    const f=fixture();f.layers[0].outPoint=1;f.layers[1].inPoint=2;
    f.call("current");expect(f.ids()).toEqual([3,4,5,6,7,8]);
    f.call("before");expect(f.ids()).toEqual([1]);f.call("after");expect(f.ids()).toEqual([2]);
    f.call("solid");f.call("source");expect(f.ids()).toEqual([3,4,5]);
  });
  it("rolls back an interrupted selection and validates requests",()=>{
    const f=fixture();f.call("text");Object.defineProperty(f.layers[3],"selected",{get:()=>false,set(){throw Error()}});
    expect(f.call("all").reason).toBe("selection-failed");expect(f.ids()).toEqual([1]);
    expect(f.call("bad").reason).toBe("invalid-selection");
    expect(f.call("text","bad").reason).toBe("invalid-selection");
    f.app.project.activeItem=null;expect(f.call("text").reason).toBe("no-active-comp");
  });
  it("recognizes every registered condition",()=>{
    for(const key of selectionKinds.filter(k=>!isLockCommand(k))){
      const f=fixture();f.call("text");expect([undefined,"no-match"]).toContain(f.call(key).reason);
    }
  });
});

describe("batch locking",()=>{
  it("locks just the selection and groups the writes for undo",()=>{
    const f=fixture();
    expect(f.lock("lockSelected").reason).toBe("no-selected-layer");
    expect(f.lock("locked").reason).toBe("no-locked");
    f.call("text"); f.call("shape","add");
    f.layers[6].locked=true;
    expect(f.lock("lockSelected")).toEqual({ok:true,count:2});
    expect(f.ids()).toEqual([]);
    expect(f.lock("locked").layers.map(l=>l.index)).toEqual([1,2,7]);
    expect(f.app.groups).toEqual(["begin","end"]);
    expect(f.call("locked").reason).toBe("invalid-selection");
  });
  it("uses stable IDs for duplicate names even after reordering, and preserves unrelated locks",()=>{
    const f=fixture();
    f.layers[0].locked=f.layers[1].locked=true;
    f.layers[7].selected=true;
    const list=f.lock("unlockAll");
    expect(list.layers).toHaveLength(2);
    f.layers.reverse();f.layers[1].locked=true;
    expect(f.lock("unlockAll",list.compId,"101,102",false)).toEqual({ok:true,count:2});
    expect(f.ids()).toEqual([8]);
    expect(f.layers.filter(l=>l.locked).map(l=>l.id)).toEqual([107]);
  });
  it("selects just the checked layers when requested",()=>{
    const f=fixture();
    f.layers[0].locked=f.layers[1].locked=f.layers[2].locked=true;
    f.layers[7].selected=true;
    const list=f.lock("locked");
    expect(f.lock("locked",list.compId,"101,103",true).count).toBe(2);
    expect(f.ids()).toEqual([1,3]);expect(f.layers[1].locked).toBe(true);
  });
  it("rejects stale layers, invalid IDs and switched compositions before any write",()=>{
    const f=fixture();f.layers[0].locked=f.layers[1].locked=true;
    const list=f.lock("locked");
    for (const id of ["","101,101","x"]) expect(f.lock("locked",list.compId,id,true).reason).toBe("invalid-selection");
    f.layers[1].locked=false;
    expect(f.lock("locked",list.compId,"101,102",true).reason).toBe("stale-locks");
    expect(f.layers[0].locked).toBe(true);
    f.app.project.activeItem=Object.assign(new CompItem(),f.app.project.activeItem);
    expect(f.lock("locked",list.compId,"101",true).reason).toBe("stale-locks");
    expect(f.app.groups).toEqual([]);
  });
  it("restores locks and selection after a failed write and ends the undo group",()=>{
    const f=fixture(); f.layers[0].selected=f.layers[1].selected=true;
    Object.defineProperty(f.layers[1],"locked",{get:()=>false,set(){throw Error()}});
    expect(f.lock("lockSelected").reason).toBe("lock-failed");
    expect(f.layers[0].locked).toBe(false);expect(f.ids()).toEqual([1,2]);
    expect(f.app.groups).toEqual(["begin","end"]);
  });
});
