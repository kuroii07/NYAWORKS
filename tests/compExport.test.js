import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {expect,it} from "vitest";
import {executeComposition} from "../src/actions/compositions";

function fixture(){
  const files=new Map([["/src/demo.aep",123],["/src/art.png",9]]),dirs=new Set(["/src","/out"]);
  class Path {
    constructor(path){this.fullName=this.fsName=path;this.name=path.split("/").pop();}
    get parent(){return new Folder(this.fsName.slice(0,this.fsName.lastIndexOf("/")));}
  }
  class File extends Path{
    static decode(s){return s;}
    get exists(){return files.has(this.fsName);}
    get length(){return files.get(this.fsName);}
    get modified(){return new Date(100);}
    copy(to){if(to.exists)throw Error("overwrite");files.set(to.fsName,this.length);return true;}
    remove(){return files.delete(this.fsName);}
  }
  class Folder extends Path{
    static selectDialog(){return null;}
    get exists(){return dirs.has(this.fsName);}
    create(){dirs.add(this.fsName);return true;}
    remove(){return dirs.delete(this.fsName);}
  }
  class CompItem{
    constructor(id,name){Object.assign(this,{id,name,width:600,height:800,numLayers:0,selected:id<=2});}
    openInViewer(){}
  }
  class FootageItem{
    id=3;name="Art";file=new File("/src/art.png");mainSource={isStill:true};
    replace(f){this.file=f;this.name=f.name;}
  }
  const source=new File("/src/demo.aep"),events=[],state={opens:[],scans:0};
  const app={beginUndoGroup(){events.push("begin");},endUndoGroup(){events.push("end");},
    open(f){
      state.opens.push(f.fsName);
      if(state.wrong && f.fsName!==source.fsName)f=source;
      const a=new CompItem(1,"镜头"),b=new CompItem(2,"镜头"),child=new CompItem(4,"Child"),art=new FootageItem();
      const items=[a,b,art,child];Object.assign(art,state.media);
      a.numLayers=1;a.layer=()=>({numProperties:1,property:()=>({propertyType:1,canSetExpression:true,expression:'comp("Child");comp(x)'})});
      if(state.shared){
        const sharedLayer=()=>({numProperties:0,source:child});
        a.layer=b.layer=sharedLayer;b.numLayers=child.numLayers=1;
        child.layer=()=>{state.scans++;return {numProperties:0};};
      }
      this.project={file:f,dirty:false,revision:2,renderQueue:{},activeItem:a,
        get selection(){return items.filter(x=>x.selected);},numItems:items.length,item:i=>items[i-1],itemByID:id=>items.find(x=>x.id===id),
        close(){events.push("close");app.project={numItems:0,dirty:false};return true;},
        reduceProject(roots){events.push(["reduce",this.file.fsName,roots.map(x=>x.id).join()]);},
        save(out){
          if(out.name.startsWith("NYAWORKS_")){
            state.temp=out.fsName;
            if(state.failTemp)throw Error("no temp");
            if(state.ignoreTemp)return;
            this.file=out;files.set(out.fsName,125);return;
          }
          if(state.changeTemp)files.set(state.temp,1);
          events.push(["save",out.fsName,art.file.fsName]);files.set(out.fsName,40);if(state.fail && out.name.includes("002"))throw Error("disk");this.file=out;}
      };
    }};
  app.open(source);state.opens=[];
  const $={global:{JSON}};
  runInNewContext(readFileSync("public/host/index.jsx","utf8"),{$,File,Folder,CompItem,FootageItem,app,CloseOptions:{},PropertyType:{PROPERTY:1}});
  const call=(r={})=>JSON.parse($.global.NYAWORKS.runComposition("compExport",JSON.stringify(r)));
  const request={op:"planExport",ids:[1,2],token:call().token,directory:"/out",merge:false,collect:true,version:true,date:false,sub:false,prefix:"",suffix:"",title:"Pack"};
  const commit=(r=request,names=call(r).files)=>call({...r,op:"writeExport",files:names});
  return {app,events,state,files,dirs,request,call,commit};
}
it("previews safe names without writes and rechecks collisions",()=>{
  const {call,request,events,files,commit}=fixture();
  const plan=call(request);
  expect(plan.files).toEqual(["镜头_v001.aep","镜头_v002.aep"]);
  expect(call({...request,version:false}).files).toEqual(["镜头.aep","镜头_2.aep"]);
  expect(call({...request,merge:true,date:true,sub:true,prefix:"x",suffix:"y"}).files[0]).toMatch(/^\d{4}-\d\d-\d\d\/xPacky\/xPacky_v001\.aep$/);
  expect(call({...request,merge:true,title:".."}).reason).toBe("badName");
  expect(call({...request,prefix:"../"}).reason).toBe("badName");
  expect(call({...request,ids:[1,1]}).reason).toBe("stale");
  files.set("/out/镜头_v001.aep",100);
  expect(commit(request,plan.files).reason).toBe("collision");
  expect(events).toEqual([]);
  expect(call({op:"pickDirectory"}).directory).toBe("");
});
it("blocks unsaved changes and stale selections",()=>{
  const {app,events,commit,request,call}=fixture();
  const names=call(request).files;
  app.project.dirty=true;
  expect(commit().reason).toBe("saveFirst");
  app.project.dirty=false;app.project.selection[1].selected=false;
  expect(commit(request,names).reason).toBe("stale");
  app.project.selection[0].selected=false;
  expect(call()).toMatchObject({project:false,rows:[{id:1}]});
  expect(events).toEqual([]);
});
it("only reduces snapshots, keeps literal expression dependencies and restores the source",()=>{
  const {app,events,request,commit,files}=fixture();
  expect(commit({...request,merge:true})).toMatchObject({ok:true,copied:1,files:["Pack_v001.aep"],warnings:["expression"]});
  expect(events).toContainEqual(["reduce",expect.stringMatching(/^\/src\/NYAWORKS_/),"1,2,4"]);
  expect(events).toContainEqual(["save","/out/Pack_v001.aep","/out/Pack_v001_Footage/1_art.png"]);
  expect(app.project.file.fsName).toBe("/src/demo.aep");
  expect(files.size).toBe(4);
});
it("never reduces or closes the original on an unexpected reopen",()=>{
  const {state,commit,events,files}=fixture();state.wrong=true;
  expect(commit().ok).toBe(false);
  expect(events.filter(e=>e==="close")).toHaveLength(1);
  expect(events.filter(e=>e[0]==="reduce")).toHaveLength(1);
  expect(files.size).toBe(2);
});
it("saves one isolated snapshot, reopens it only for subsequent outputs and scans shared comps once",()=>{
  const {app,state,request,commit,events,files}=fixture();
  state.shared=true;app.open(app.project.file);state.opens=[];
  expect(commit({...request,collect:false})).toMatchObject({ok:true,copied:0});
  expect(state.opens).toEqual([state.temp,"/src/demo.aep"]);
  expect(events.filter(e=>e[0]==="reduce")).toEqual([["reduce",state.temp,"1,4"],["reduce",state.temp,"2,4"]]);
  expect(state.scans).toBe(1);
  expect(files.has(state.temp)).toBe(false);
  expect(files.get("/src/demo.aep")).toBe(123);
});
it.each(["ignoreTemp","failTemp"])("never reduces or closes the source when save-as fails (%s)",mode=>{
  const {app,state,commit,events,files}=fixture();state[mode]=true;
  expect(commit().ok).toBe(false);
  expect(app.project.file.fsName).toBe("/src/demo.aep");
  expect(events).toEqual([]);expect(files.size).toBe(2);
});
it("rejects a changed snapshot before the next export",()=>{
  const {state,commit,files,app}=fixture();state.changeTemp=true;
  expect(commit().ok).toBe(false);
  expect(state.opens).toEqual(["/src/demo.aep"]);
  expect(app.project.file.fsName).toBe("/src/demo.aep");
  expect(files.has("/out/镜头_v001.aep")).toBe(false);
});
it("rolls back a failed second save without removing previous files",()=>{
  const {app,state,commit,files,dirs}=fixture();state.fail=true;
  files.set("/out/keep.aep",23);
  expect(commit()).toMatchObject({ok:false,reason:"write"});
  expect(files.size).toBe(3);expect(files.get("/out/keep.aep")).toBe(23);
  expect(dirs.size).toBe(2);expect(app.project.file.fsName).toBe("/src/demo.aep");
});
it.each([["missing",{footageMissing:true}],["proxy",{proxySource:{}}],["sequence",{mainSource:{isStill:false}}]])("reports %s and refuses incomplete collection",(reason,media)=>{
  const {state,commit,request,files}=fixture();state.media=media;
  expect(commit().reason).toBe(reason);expect(files.size).toBe(2);
  expect(commit({...request,collect:false}).warnings).toContain(reason);
});
it("rejects mismatched host replies at the bridge",async()=>{
  const env={__adobe_cep__:{evalScript:(_,cb)=>cb('{"ok":true,"kind":"exported","files":[]}')}};
  expect((await executeComposition("compExport",undefined,env)).success).toBe(false);
});
