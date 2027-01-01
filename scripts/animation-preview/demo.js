(()=>{function sample(){class CompItem {}
  class KeyframeEase { constructor(speed,influence){this.speed=speed;this.influence=influence;} }
  const comp=Object.assign(new CompItem(),{id:11,name:"片头动画",time:2,duration:10,frameDuration:.04,selectedLayers:[]});
  const PropertyType={PROPERTY:1},KeyframeInterpolationType={LINEAR:1,BEZIER:2,HOLD:3};
  const undo=[], $={global:{JSON}},app={project:{activeItem:comp},executeCommand:id=>undo.push(id),beginUndoGroup:()=>undo.push(1),endUndoGroup:()=>undo.push(0)};
  // Simulated filesystem, used only by the local preview.
  const exported=new Set();
  class File {
    constructor(path){this.fsName=path;this.name=path.split("/").pop();this.parent=new Folder(path.slice(0,path.lastIndexOf("/")));this.modified=new Date(0);this.length=1;}
    get exists(){return exported.has(this.fsName)}
    static decode(s){return s}
  }
  class Folder {
    constructor(path){this.fsName=path}
    get exists(){return !this.fsName.endsWith(".aep") && !this.fsName.endsWith("_Footage")}
    static selectDialog(){return new Folder("D:/模拟导出/模板")}
  }
  app.exported=exported;
  app.project.file=new File("D:/模拟工程/星轨包装.aep");
  exported.add(app.project.file.fsName);
  app.project.dirty=false;app.project.renderQueue={rendering:false};
  class Shape {}
  const ViewerType={VIEWER_COMPOSITION:1};
  /* NYAWORKS_HOST */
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
    return {index,name:"Layer "+index,selectedProperties:[p],p,inPoint:0,outPoint:10,property:()=>({property:()=>p})};
  }
  const layers=[layer(1,[0,3,15]),layer(3,[3,21,24]),layer(5,[]),layer(7,[])];
  comp.selectedLayers=[layers[1],layers[0]];
  const host=$.global.NYAWORKS;
  const call=(...args)=>JSON.parse(host.runLayerTool(...args));
  const frames=l=>l.p.data.map(k=>Math.round(k.t*25));
  return {comp,host,call,layers,frames,undo,layer,app,CompItem};
}
localStorage.setItem("nyaworks.updates.lastSeenVersion.v1","{{version}}");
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
const fixture=sample();
if(location.search==="?compositions"){
  compositionSample(fixture);
  return;
}
function compositionSample({host,app,CompItem}){
  const project=app.project,items=[];
  let id=10;
  function make(name,fps=25,duration=10){
    const layers=[];
    const c=Object.assign(new CompItem(),{
      displayStartFrame:0,bgColor:[0,0,0],motionBlur:false,frameBlending:false,shutterAngle:180,shutterPhase:-90,
      preserveNestedFrameRate:false,preserveNestedResolution:false,
      id:++id,name,width:960,height:540,frameDuration:1/fps,duration,workAreaStart:0,workAreaDuration:duration,time:3,
      layers,layer:i=>layers[i-1],openInViewer(){project.activeItem=c;},
      duplicate(){const copy=make(c.name,1/c.frameDuration,c.duration);copy.width=c.width;copy.height=c.height;c.layers.forEach(l=>add(copy,l.name,l.inPoint,l.outPoint,l.source));return copy;},
      remove(){items.splice(items.indexOf(c),1);}
    });
    Object.defineProperties(c,{
      frameRate:{get:()=>1/c.frameDuration,set:v=>{c.frameDuration=1/v}},
      selectedLayers:{get:()=>layers.filter(l=>l.selected)},numLayers:{get:()=>layers.length},
      usedIn:{get:()=>items.filter(p=>p.layers.some(l=>l.source===c))}
    });
    const options={guidesVisibility:true,guidesSnap:false,guidesLocked:false};
    Object.assign(c,{guides:[],pixelAspect:1,comment:"",
      addGuide(orientationType,position){return this.guides.push({orientationType,position})-1;},
      removeGuide(index){this.guides.splice(index,1);},
      openInViewer(){project.activeItem=c;return app.activeViewer={type:1,views:[{options}],activeViewIndex:0,setActive:()=>true};}
    });
    function simulatedLayer(source){
      const l=add(c,"Shape",0,duration,source);
      const node=()=>({setValue(){},addProperty:node,property:node,addToMotionGraphicsTemplateAs:()=>true});
      const property=l.property;
      l.property=k=>k==="ADBE Transform Group"?property(k):node();l.enabled=true;l.essentialProperty={numProperties:1,property:()=>({valueAtTime:()=>75})};
      l.moveToBeginning=()=>{layers.splice(layers.indexOf(l),1);layers.unshift(l);};
      l.moveToBeginning();return l;
    }
    layers.addShape=()=>simulatedLayer();
    layers.add=simulatedLayer;
    items.push(c);return c;
  }
  function add(c,name,start,end,source){
    const prop={value:[480,270],numKeys:0,propertyType:1,isTimeVarying:false,expressionEnabled:false,setValue(v){this.value=v;}};
    const props={};
    const transform={numProperties:1,property:n=>props[n]??=(typeof n==="number"?prop:{...prop})};
    const textProps={numProperties:1,property:n=>n==="ADBE Text Animators"?{numProperties:0}:prop};
    const l={property:k=>k==="ADBE Transform Group"?transform:k==="ADBE Text Properties"?textProps:{numProperties:0,property:()=>prop},id:++id,name,inPoint:start,outPoint:end,startTime:start,source,containingComp:c,stretch:100,
      setParentWithJump(parent){this.parent=parent;},moveToEnd(){},
      get index(){return c.layers.indexOf(l)+1;},
      duplicate(){const copy=add(c,l.name,l.inPoint,l.outPoint,l.source);c.layers.pop();c.layers.splice(l.index-1,0,copy);return copy;},
      replaceSource(value){this.source=value;},
      remove(){c.layers.splice(c.layers.indexOf(l),1);}};
    c.layers.push(l);return l;
  }
  const main=make("片头 01",25,501/25),other=make("片尾 01",30,8),child=make("标题动画",25,6);
  main.width=1920;main.height=1080;
  const a=add(main,"主标题",2,8,child),b=add(main,"副标题",1,5);
  add(other,"片尾标题",0,6,child);add(other,"背景",0,8);
  const title=make("NYAWORKS 标题",25,501/25),stillMain=make("静态文字",25,501/25);
  title.width=1920;title.height=1080;
  const still=add(stillMain,"标题预合成",0,title.duration,title);
  const text=add(title,"NYAWORKS",0,title.duration);
  text.matchName="ADBE Text Layer";
  const readGroup=text.property;
  text.property=k=>k==="ADBE Text Properties"?{numProperties:1,property:n=>n===1?{propertyType:1,numKeys:0}:{numProperties:0}}:readGroup(k);
  const textComp=make("文字",25,5);
  add(textComp,"标题文字",0,5);
  add(child,"文字",0,5,textComp);add(child,"装饰线",.5,6);
  Object.defineProperties(project,{numItems:{get:()=>items.length},selection:{get:()=>items.filter(c=>c.selected)}});
  project.items={addComp:(name,width,height,par,duration,fps)=>Object.assign(make(name,fps,duration),{width,height,pixelAspect:par})};
  project.item=i=>items[i-1];project.showWindow=()=>{};
  const optionsDemo=new URLSearchParams(parent.location.search).has("options");
  if(optionsDemo)Object.assign(other,{displayStartFrame:1001,bgColor:[1,1,1],motionBlur:true,shutterAngle:90});
  const trimming=new URLSearchParams(parent.location.search).has("trim");
  if(trimming){
    main.duration=10;main.workAreaStart=2;main.workAreaDuration=3;
    add(main,"背景",0,10).locked=true;
    add(main,"片尾字幕",8,10);
    add(other,"片头引用",0,8,main);
    other.workAreaStart=1;other.workAreaDuration=5;
    for(const c of items)for(const l of c.layers){
      let time=l.startTime;
      Object.defineProperty(l,"startTime",{get:()=>time,set:v=>{l.inPoint+=v-time;l.outPoint+=v-time;time=v;}});
    }
  }
  const navigation=new URLSearchParams(parent.location.search).has("usage");
  if(navigation){
    add(main,"片尾字幕",9,15,child);
    add(other,"备用标题",1,6,child).locked=true;
    main.selectedProperties=[{propertyType:1,selectedKeys:[1,2],keyTime:i=>i===1?2:4}];
  }
  function draw(note){
    const c=project.activeItem;
    const label=(selector,text)=>{const el=parent.document.querySelector(selector);if(el)el.textContent=text;};
    label("#state",c.name);
    label("#span",note||"模拟工程");
    label("#rows","工作区 "+(+c.workAreaStart.toFixed(3))+" – "+(+(c.workAreaStart+c.workAreaDuration).toFixed(3))+" s　·　时长 "+(+c.duration.toFixed(3))+" s");
  }
  window.selectCompositionSample=i=>{
    items.forEach(c=>{c.selected=false;c.layers.forEach(l=>l.selected=false);});
    if(i===6){
      project.activeItem=null;
      for(const id of ["state","span","rows"])parent.document.querySelector("#"+id).textContent=id==="state"?"未选择合成":"";
      return;
    }
    if(trimming){
      project.activeItem=i===2?other:main;
      if(i===0 || i===1)a.selected=true;
      if(i===1)b.selected=true;
      if(i===2)other.layer(1).selected=true;
      draw(["主标题 · 2–8 秒","主标题 + 副标题","片尾标题","未选图层"][i]);return;
    }
    if(navigation){
      project.activeItem=i===1?main:i===2?textComp:child;
      if(i===0||i===3)child.selected=true;
      if(i===3)textComp.selected=true;
      if(i===1)a.selected=true;
      draw(["4 处引用","主标题 · 2、4 秒选键","1 处引用","已选两个合成"][i]);return;
    }
    if(i===5){other.selected=true;project.activeItem=other;draw("单选片尾");return;}
    if(new URLSearchParams(parent.location.search).has("guides")){
      if(i===3)main.selected=other.selected=child.selected=true;
      project.activeItem=[main,other,child][i]||main;
      other.width=1080;other.height=1920;child.width=child.height=1080;
      project.activeItem.openInViewer();draw("模拟合成 · "+project.activeItem.width+" × "+project.activeItem.height);return;
    }
    project.activeItem=i===4?stillMain:i===3?child:main;
    if(i===4)still.selected=true;
    if(i===2)main.selected=other.selected=true;
    if(i<2)a.selected=true;
    if(i===1)b.selected=true;
    draw(["主标题 · 第 2–8 秒","预合成和普通层混选","25 fps + 30 fps","点返回父合成","静态文字 · 501 帧"][i]);
  };
  window.selectCompositionSample(optionsDemo?2:new URLSearchParams(parent.location.search).has("export")?2:0);
  window.__adobe_cep__={evalScript(s,cb){
    if(s.startsWith("NYAWORKS.setTextEditorAppearance(")) return cb('{"ok":true}');
    if(s.startsWith("NYAWORKS.runComposition(")){
      const [key,encoded]=JSON.parse("["+s.slice(s.indexOf("(")+1,-1)+"]");
      if(key==="compExport" && JSON.parse(encoded).op==="writeExport"){
        const req=JSON.parse(encoded);
        const plan=JSON.parse(host.runComposition(key,JSON.stringify({...req,op:"planExport"})));
        if(!plan.ok)return cb(JSON.stringify(plan));
        if(JSON.stringify(plan.files)!==JSON.stringify(req.files))return cb(JSON.stringify({ok:false,reason:"collision"}));
        plan.files.forEach(file=>app.exported.add(req.directory+"/"+file));
        draw("模拟导出 · 未写入磁盘");
        return cb(JSON.stringify({...plan,kind:"exported",copied:0,warnings:[]}));
      }
      if(key==="compGuides" && JSON.parse(encoded).op==="guideFrame"){
        const c=items.find(c=>c.id===JSON.parse(encoded).targetId)||project.activeItem,canvas=document.createElement("canvas");canvas.width=c.width;canvas.height=c.height;
        const ctx=canvas.getContext("2d");ctx.scale(c.width/960,c.height/540);
        const sky=ctx.createLinearGradient(0,0,0,540);
        ["#182340","#72587f","#f49778","#fdc891","#7b667a","#213451"].forEach((color,i)=>sky.addColorStop(i/5,color));
        ctx.fillStyle=sky;ctx.fillRect(0,0,960,540);
        ctx.fillStyle="#ffe2ac";ctx.beginPath();ctx.ellipse(650,207,59,59*960*c.height/(540*c.width),0,0,Math.PI*2);ctx.fill();
        for(let n=0;n<4;n++){
          ctx.beginPath();ctx.moveTo(0,540);
          for(let i=0;i<=960;i+=5)ctx.lineTo(i,240+n*52+52*Math.sin(i/144+1.5*n)+14*Math.cos(i/38+n)+6*Math.sin(i/12));
          ctx.lineTo(960,540);ctx.fillStyle=["#875570","#523f62","#302f4c","#17243b"][n];ctx.fill();
        }
        if(c.layers.some(l=>l.enabled && l.comment?.endsWith(":film:1"))){
          ctx.fillStyle="#000";ctx.fillRect(0,0,960,67.5);ctx.fillRect(0,472.5,960,67.5);
        }
        return cb(JSON.stringify({ok:true,kind:"guideFrame",path:canvas.toDataURL()}));
      }
      if(key==="compSize" && JSON.parse(encoded).op==="sizeFrame"){
        const c=document.createElement("canvas");c.width=960;c.height=540;
        const ctx=c.getContext("2d");ctx.fillStyle="#143a47";ctx.fillRect(0,0,960,540);
        ctx.fillStyle="#ffe2ab";ctx.font="bold 110px Microsoft YaHei";ctx.textAlign="center";ctx.fillText("NYAWORKS",480,310);
        return cb(JSON.stringify({ok:true,kind:"sizeFrame",path:c.toDataURL()}));
      }
      if(key==="autoCrop" && JSON.parse(encoded).op==="render"){
        const req=JSON.parse(encoded),state=JSON.parse(host.runComposition(key,JSON.stringify({...req,op:"inspect"})));
        const row=state.rows[req.index],paths=[];
        for(let i=req.frame;i<Math.min(row.frames,req.frame+6);i++){
          const canvas=document.createElement("canvas");canvas.width=row.width;canvas.height=row.height;
          const ctx=canvas.getContext("2d"),x=canvas.width/2+Math.round(Math.sin((row.first+i)*Math.PI/75)*canvas.width*.16);
          if(row.id===title.id){
            ctx.fillStyle="#f0f5ff";ctx.font="bold 148px Microsoft YaHei";ctx.textAlign="center";ctx.textBaseline="middle";
            ctx.fillText("NYAWORKS",canvas.width/2,canvas.height/2);
            paths.push(canvas.toDataURL());continue;
          }
          ctx.translate(x,canvas.height/2);ctx.scale(canvas.width/960,canvas.height/540);
          ctx.fillStyle="#ffcc7a";ctx.beginPath();ctx.moveTo(-205,0);ctx.lineTo(-176,-29);ctx.lineTo(-147,0);ctx.lineTo(-176,29);ctx.fill();
          ctx.fillStyle="#f0f5ff";ctx.font="bold 60px Microsoft YaHei";ctx.fillText("标题动画",-119,20);
          ctx.fillStyle="#ffcc7a";ctx.fillRect(-119,36,293,4);
          paths.push(canvas.toDataURL());
        }
        setTimeout(()=>cb(JSON.stringify({ok:true,kind:"cropFrames",paths,token:state.token})),25);return;
      }
    }
    const args=()=>JSON.parse("["+s.slice(s.indexOf("(")+1,-1)+"]");
    if(s==="NYAWORKS.getActionContext()")return cb(host.getActionContext());
    if(s.startsWith("NYAWORKS.runComposition(")){
      const [key,req]=args(),raw=host.runComposition(key,req),r=JSON.parse(raw);
      if(r.kind==="cropped")draw("模拟裁边完成 · "+r.count+" 项");
      if(r.ok && !r.kind)draw(key==="duplicateComp"?"已复制 "+(r.name||r.count+" 项"):key==="locateComp"?"已在项目中选中":(key==="compDuration" || key==="compFps")?"已修改 "+r.count+" 项":"模拟工程");
      if(key==="compOptions" && r.ok && !r.kind)draw("已更新合成参数 × "+r.count);
      if(key==="sameSourceLayers" && r.ok)draw("同源层 × "+r.count);
      if(key==="compUsage" && r.ok && !r.kind)draw(r.notice?"锁定层":project.activeItem.selectedLayers[0]?.name);
      if(key==="compSize" && r.ok && !r.kind){
        const edited=JSON.parse(req).original;draw(edited?"模拟修改原合成":"模拟生成 · "+r.count+" 项");
        parent.document.querySelector("#rows").textContent=edited?r.name:project.selection.map(c=>c.name).join(" · ")||r.name;
      }
      if(key==="duplicateComp" && r.ok && !r.kind){
        const c=project.activeItem,layer=c.selectedLayers[0];
        const root=layer?.source||project.selection[0];
        const names=[];
        for(let node=root;node;node=node.layer(1)?.source)names.push(node.name);
        parent.document.querySelector("#rows").textContent="副本路径　"+names.join(" → ");
      }
      return cb(raw);
    }
    if(s.startsWith("NYAWORKS.runLayerAction(")){
      const {action,modifier}=JSON.parse(decodeURIComponent(args()[0]));
      const c=project.activeItem,selected=c.selectedLayers;
      if(action==="precompose-selected" && selected.length){
        draw("模拟预合成 · "+({none:"匹配时长",shift:"完整时长",ctrl:"逐层",alt:"裁切"}[modifier]));
        return cb(JSON.stringify({ok:true,createdItems:modifier==="ctrl"?selected.length:1}));
      }
      if(action==="unprecompose-selected" && selected.length===1 && selected[0].source){
        draw("模拟解预合成 · "+selected[0].source.numLayers+" 层");
        return cb(JSON.stringify({ok:true,createdLayers:selected[0].source.numLayers}));
      }
    }
    cb(JSON.stringify({ok:false,reason:"invalid-selection"}));
  }};
  if (parent.location.pathname === "/appearance") return;
  window.addEventListener("load",()=>{
    const id=setInterval(()=>{
      const target=document.querySelectorAll(".nav-item")[3];
      if(target){
        clearInterval(id);target.click();
        const params=new URLSearchParams(parent.location.search);
        if(params.has("options") && !params.has("grid"))requestAnimationFrame(()=>{
          document.querySelector("[data-home-tool=compOptions]")?.click();
          if(params.has("match")){
            const open=()=>{
              const tab=document.querySelector("[data-match-tab]");
              if(tab){tab.click();return;}
              requestAnimationFrame(open);
            };
            open();
          }
        });
        else if(params.has("trim") && !params.has("grid"))requestAnimationFrame(()=>document.querySelector(params.get("trim")==="end"?"[data-home-tool=endToLayers]":"[data-home-tool=trimWorkArea]")?.click());
        else if(params.has("usage") && !params.has("grid"))requestAnimationFrame(()=>document.querySelector("[data-home-tool=compUsage]")?.click());
        else if(params.has("guides"))requestAnimationFrame(()=>{
          document.querySelector("[data-home-tool=compGuides]")?.click();
          const preset=params.get("tool");
          if(["plane","grid","film"].includes(preset)){
            let tries=0;
            const pick=setInterval(()=>{
              const el=document.querySelector("[data-guide="+preset+"]");
              if(el){el.click();document.querySelector(".gd-key button")?.click();}
              if(el||++tries>=80)clearInterval(pick);
            },50);
          }
        });
        else if(params.has("export"))requestAnimationFrame(()=>document.querySelector("[data-home-tool=compExport]")?.click());
        else if(params.has("fps") || params.has("duration"))requestAnimationFrame(()=>document.querySelector(params.has("fps")?"[data-home-tool=compFps]":"[data-home-tool=compDuration]")?.click());
        else if(params.has("size"))requestAnimationFrame(()=>document.querySelector("[data-home-tool=compSize]")?.click());
      }
    },60);
  });
}
const mode=location.search.slice(1).split("&")[0];
const motion=mode==="motion" || mode==="layers";
if(motion){
  const a=fixture.layer(1,[0,10,20,30]),b=fixture.layer(2,[0,10,20,30]),c=fixture.layer(3,[0,10,20,30]);
  a.name="标题 · 2D";b.name="卡片 · 3D";
  c.name="角标 · 2D";b.threeDLayer=true;
  for(const l of [a,b,c]){
    // Simulate AE's indexed Effect Parade only inside the browser demo.
    const list=l.effects=[];
    const effects={get numProperties(){return list.length;},canAddProperty:()=>true,property:i=>list[i-1],
      addProperty(matchName){
        const control={value:0,setValue(value){this.value=value;}};
        const effect={matchName,name:"",property:()=>control,get propertyIndex(){return list.indexOf(effect)+1;},remove(){list.splice(list.indexOf(effect),1);}};
        list.push(effect);return effect;
      }};
    const property=l.property;
    const rotation={...l.p,name:l===b?"Z 旋转":"旋转",matchName:"ADBE Rotate Z",canSetExpression:true,expressionEnabled:true,expression:"",value:0,numKeys:0};
    const scale=l.scale={...rotation,name:"缩放",matchName:"ADBE Scale",value:l===b?[100,100,100]:[100,100]};
    const marker={numKeys:2,keyTime:k=>k};
    const opacity={...rotation,name:"不透明度",matchName:"ADBE Opacity",value:100};
    const doc={...rotation,name:"源文本",matchName:"ADBE Text Document",valueAtTime:()=>({text:l===b?"喵创 · NYAWORKS":"得分 12,800 分"})};
    l.property=id=>id==="ADBE Text Properties"?{property:()=>doc}:id==="ADBE Marker"?marker:id==="ADBE Effect Parade"?effects:id==="ADBE Transform Group"?
      {property:n=>n==="ADBE Opacity"?opacity:n==="ADBE Rotate Z"?rotation:n==="ADBE Scale"?scale:l.p}:property(id);
    Object.assign(l.p,{name:"位置",matchName:"ADBE Position",isSeparationLeader:true,canSetExpression:true,expressionEnabled:true,expression:"",value:l===b?[300,400,80]:[300,200]});
    l.p.data.forEach((k,i)=>{k.v=l.p.value.slice();k.v[0]+=i*300;});
  }
  fixture.layers=fixture.comp.selectedLayers=location.search.includes("depth")?[b]:[a,b,c];
  if(location.search.includes("expressions")){
    for(const [i,l] of [a,b,c].entries()){
      const p=l.property("ADBE Transform Group").property("ADBE Opacity");
      p.expression=["60 + 35 * Math.sin(time * 5)","value * 0.5",""][i];
      p.expressionEnabled=i===0;
      l.selectedProperties=[p];
    }
    const layoutKey="nyaworks.animation.sections.v1",previous=localStorage.getItem(layoutKey);
    localStorage.setItem(layoutKey,JSON.stringify({order:[],collapsed:["keyframes","curves","motion","loops","graphics"]}));
    const watch=new MutationObserver(()=>{
      if(!document.querySelector("[data-home-tool=transferExpressions]"))return;
      watch.disconnect();
      if(previous===null)localStorage.removeItem(layoutKey);else localStorage.setItem(layoutKey,previous);
    });
    watch.observe(document.documentElement,{subtree:true,childList:true});
  }
  if(location.search.includes("graphics")){
    a.name="得分 · 2D";fixture.layers=fixture.comp.selectedLayers=[a];
    installArrowMock(fixture.comp,a);
  }
  if(location.search.includes("media")){
    fixture.layers=fixture.comp.selectedLayers=[a,b];
    for(const l of [a,b]){
      const remap={expression:"",expressionEnabled:true,matchName:"ADBE Time Remapping"},original=l.property;
      const duration=l===a?2:1;
      Object.assign(l,{name:l===a?"光影.mov":"跳动图标.gif",selectedProperties:[],stretch:100,startTime:0,inPoint:0,outPoint:duration,
        canSetTimeRemapEnabled:true,timeRemapEnabled:false,source:{duration,frameDuration:.04,hasVideo:true}});
      l.property=id=>id==="ADBE Time Remapping"?remap:original(id);
    }
  }
}
if(location.search.includes("cleanup")){
  const layout="nyaworks.animation.sections.v1",prev=localStorage.getItem(layout);
  localStorage.setItem(layout,JSON.stringify({order:[],collapsed:["keyframes","curves","motion","loops","graphics"]}));
  const watch=new MutationObserver(()=>{
    if(!document.querySelector("[data-home-tool=batchCleanup]"))return;
    watch.disconnect();
    if(prev===null)localStorage.removeItem(layout);else localStorage.setItem(layout,prev);
  });
  watch.observe(document.documentElement,{subtree:true,childList:true});
  Object.assign(fixture.comp,{width:1920,height:1080});
  for(const [i,l] of fixture.layers.entries()){
    const p=l.p;
    Object.assign(l,{id:i+1,locked:i===2,nullLayer:true,numProperties:4});
    Object.assign(p,{propertyIndex:2,propertyDepth:2,propertyGroup:()=>root,keySelected:k=>p.data[k-1].sel,
      valueAtTime:()=>p.value,setValue:v=>p.value=v});
    p.data.forEach((k,n)=>k.sel=n===1 || n===2);
    function basic(name,matchName,value,expression=""){
      return {name,matchName,value,propertyDepth:2,propertyType:1,propertyGroup:()=>root,canSetExpression:true,
        expression,expressionEnabled:!!expression,numKeys:0,setValue(v){this.value=v;}};
    }
    const props=[basic("锚点","ADBE Anchor Point",[0,0]),p,basic("缩放","ADBE Scale",[85,85]),
      basic("旋转","ADBE Rotate Z",20),basic("不透明度","ADBE Opacity",90,"value*0.8")];
    props[4].expressionEnabled=i!==1;
    props.forEach((v,n)=>v.propertyIndex=n+1);
    const root={name:"变换",matchName:"ADBE Transform Group",propertyIndex:1,numProperties:5,property:n=>typeof n==="number"?props[n-1]:props.find(v=>v.matchName===n)};
    const group=(matchName,names)=>{
      const items=names.map(name=>({name,matchName:name,numProperties:0,remove(){items.splice(items.indexOf(this),1);}}));
      return {matchName,get numProperties(){return items.length;},property:n=>items[n-1]};
    };
    const comments=["入场","停留"];
    const marker={matchName:"ADBE Marker",get numKeys(){return comments.length;},keyValue:n=>({comment:comments[n-1]}),keyTime:n=>n,removeKey:n=>comments.splice(n-1,1)};
    const groups=[root,group("ADBE Effect Parade",i?["填充"]:["高斯模糊","发光"]),group("ADBE Mask Parade",i?["卡片边缘"]:["标题裁切"]),marker];
    l.property=id=>typeof id==="number"?groups[id-1]:groups.find(g=>g.matchName===id);
  }
}
const libraryDemo=location.search.includes("library");
if(libraryDemo){
  const [a,b]=fixture.layers;
  fixture.layers=[a,b];
  Object.assign(fixture.comp,{workAreaStart:0,workAreaDuration:2});
  for(const l of fixture.layers){
    const prior=l.property,transform=prior("ADBE Transform Group");
    const root={name:"变换",matchName:"ADBE Transform Group",propertyIndex:1,propertyType:2};
    const props=[l.p,l.scale,transform.property("ADBE Rotate Z"),transform.property("ADBE Opacity")];
    props.forEach((p,i)=>Object.assign(p,{propertyDepth:2,propertyIndex:i+1,propertyGroup:()=>root,expressionEnabled:false,valueAtTime:()=>p.value}));
    root.property=id=>typeof id==="number"?props[id-1]:props.find(p=>p.matchName===id);
    const doc=prior("ADBE Text Properties").property(1);
    const text={name:"文本",matchName:"ADBE Text Properties",propertyIndex:2,propertyType:2,property:()=>doc};
    Object.assign(doc,{propertyDepth:2,propertyIndex:1,propertyGroup:()=>text,expressionEnabled:false});
    l.property=id=>id===1 || id===root.matchName?root:id===2 || id===text.matchName?(l===a?text:null):prior(id);
    l.id=l.index;
  }
  const keys=a.p.data.slice(0,2);
  window.chooseLibraryTarget=mode=>{
    if(document.readyState==="complete")show("模拟选区已切换");
    fixture.comp.selectedLayers=mode==="layers"?[a,b]:mode==="none"?[]:[a];
    a.selectedProperties=mode==="empty" || mode==="keys"?[a.p]:[];
    b.selectedProperties=[];
    if(a.selectedProperties.length)a.p.data.splice(0,a.p.data.length,...(mode==="keys"?keys:[]));
  };
  window.chooseLibraryTarget("empty");
}
if(location.search.includes("utilities")){
  const layers=fixture.layers,comp=fixture.comp;
  Object.assign(comp,{workAreaStart:0,workAreaDuration:2,openInViewer(){}});
  Object.defineProperties(comp,{numLayers:{get:()=>layers.length},selectedLayers:{get:()=>layers.filter(l=>l.selected)}});
  comp.layer=i=>layers[i-1];
  for(const [i,l] of layers.entries()){
    const p=l.p,prior=l.property;
    const root={name:"变换",matchName:"ADBE Transform Group",propertyIndex:6,propertyType:2,numProperties:1,propertyGroup:()=>l,property:()=>p};
    let source=["value；",'thisComp.layer("已删除的图层").transform.position',"value + Math.sin(time*4)*10"][i],on=true;
    Object.assign(l,{id:i+1,selected:true,locked:false,enabled:true,solo:false,numProperties:1});
    Object.assign(p,{name:["不透明度","位置","旋转"][i],matchName:["ADBE Opacity","ADBE Position","ADBE Rotate Z"][i],propertyIndex:i+1,propertyDepth:2,propertyGroup:()=>root,selected:true,canVaryOverTime:true});
    p.data.forEach((k,n)=>k.v=i===1?[200+n*30,180,n*10]:i===0?30+n*15:n*30);
    p.value=i===1?[200,180,0]:100;
    p.setValue=v=>{p.value=v;};
    p.setValueAtTime=(t,v)=>{const k=p.data.find(k=>Math.abs(k.t-t)<1e-7);if(k)k.v=v;else p.data.push({t,v,sel:false});p.data.sort((a,b)=>a.t-b.t);};
    Object.defineProperties(p,{
      expression:{get:()=>source,set:v=>{source=v;on=!!v;}},expressionEnabled:{get:()=>on,set:v=>{on=v;}},
      expressionError:{get:()=>source.includes("；")?"SyntaxError · 表达式含全角分号":source.includes("已删除")?"ReferenceError · 找不到图层「已删除的图层」":""}
    });
    p.valueAtTime=(t,pre)=>{if(!pre && on && p.expressionError)throw Error(p.expressionError);return i===1?[200+t*20,180,t*10]:100+(!pre&&on?Math.sin(t*4)*10:0);};
    l.property=id=>id===1 || id===6 || id==="ADBE Transform Group"?root:prior(id);
    Object.defineProperty(l,"selectedProperties",{get:()=>p.selected?[p]:[]});
    const effects=l.property("ADBE Effect Parade"),add=effects.addProperty;
    effects.addProperty=id=>{const fx=add(id);fx.numProperties=2;fx.property(1).matchName=id+"-0001";return fx;};
  }
}
const rhythm=mode==="rhythm";
const paste=["paste","relative","exit","rhythm"].includes(mode);
if(rhythm){
  const source=fixture.layer(1,[0,5,20]),a=fixture.layer(2,[30,40,50]),b=fixture.layer(3,[10,30,50]);
  Object.assign(a.p,{name:"旋转",matchName:"ADBE Rotate Z"});
  Object.assign(b.p,{name:"位置",matchName:"ADBE Position",isSpatial:true,
    keyRoving:()=>false,keyInSpatialTangent:()=>[0,0,0],keyOutSpatialTangent:()=>[0,0,0],
    keySpatialAutoBezier:()=>false,keySpatialContinuous:()=>false,
    setSpatialAutoBezierAtKey(){},setSpatialContinuousAtKey(){},setSpatialTangentsAtKey(){}});
  b.threeDLayer=true;
  b.p.data.forEach((key,i)=>key.v=[200+i*120,360,50*i]);
  fixture.layers=[source,a,b];
  fixture.comp.selectedLayers=[source];
  fixture.call("copyKeys");
  fixture.comp.selectedLayers=[a,b];
}else if(paste){
  const [a,,c,d]=fixture.layers;
  a.p.data.splice(2); a.p.data[1].t=6/25;
  a.p.data[1].v=100;
  if(mode==="relative"){
    for(const [layer,x,y] of [[a,100,200],[c,600,320],[d,920,560]]){
      Object.assign(layer.p,{
        matchName:"ADBE Position",name:"Position",isSpatial:true,value:[x,y],
        keyRoving:()=>false,keyInSpatialTangent:()=>[0,0],keyOutSpatialTangent:()=>[0,0],
        keySpatialAutoBezier:()=>false,keySpatialContinuous:()=>false,
        setSpatialAutoBezierAtKey(){},setSpatialContinuousAtKey(){},setSpatialTangentsAtKey(){},
        setValue(v){this.value=v;},valueAtTime(){return this.data[0]?.v || this.value;}
      });
    }
    a.p.data[0].v=[100,200];a.p.data[1].v=[180,200];
  }
  fixture.comp.selectedLayers=[a];fixture.call("copyKeys");
  c.inPoint=15/25;d.inPoint=40/25;
  c.outPoint=80/25;d.outPoint=120/25;
  fixture.comp.selectedLayers=[c,d];
}
if(mode==="stagger"){
  fixture.comp.time=12/25;
  fixture.layers=Array.from({length:6},(_,i)=>{
    const l=fixture.layer(i+1,[i,i+[6,9,4,8,5,7][i]]);
    l.name="卡片 "+String.fromCharCode(65+i);
    l.p.data[0].v=0;l.p.data[1].v=100;
    l.outPoint=46/25;
    return l;
  });
  fixture.comp.selectedLayers=fixture.layers.slice().reverse();
}
const batch=mode==="values";
const names=["位置","缩放","锚点","不透明度","方向"];
const history=[];
const valueKinds=new Map();
if(batch){
  const sampleMode=new URLSearchParams(location.search).get("sample");
  fixture.layers=Array.from({length:3},(_,i)=>{
    const l=fixture.layer(i+1,[i*3,12+i*3]);
    l.name="卡片 "+String.fromCharCode(65+i);
    l.threeDLayer=sampleMode==="3d" || (sampleMode!=="2d" && i===1);
    const props=["ADBE Position","ADBE Scale","ADBE Anchor Point","ADBE Opacity"];
    if(l.threeDLayer)props.push("ADBE Orientation");
    l.selectedProperties=props.map((matchName,k)=>{
      const p=k?fixture.layer(1,[i*3,12+i*3]).p:l.p;
      p.name=names[k];p.matchName=matchName;
      p.unitsText=k===1||k===3?"%":k===4?"°":"px";
      p.data.forEach((key,j)=>{
        const v=[[240+i*240,480-j*160,120+j*30],[80+20*j,80+20*j,90+10*j],[60,40+j*20,10],20+j*70,[0,0,j*45]][k];
        key.v=Array.isArray(v)?v.slice(0,l.threeDLayer?3:2):v;
      });
      return p;
    });
    l.property=()=>({property:name=>l.selectedProperties.find(p=>p.matchName===name)});
    return l;
  });
  fixture.comp.selectedLayers=fixture.layers;
}
function showValues(title,kind){
  const values=fixture.layers.map(l=>l.selectedProperties[kind]?.data.map(k=>k.v)??["—"]);
  parent.render(title,fixture.layers.map(l=>fixture.frames(l)),values,names[kind],history.length);
}
window.undoValues=()=>{
  const entry=history.pop();
  if(!entry)return;
  fixture.layers.forEach((l,i)=>l.selectedProperties[entry.kind]?.data.forEach((k,j)=>k.v=entry.values[i][j]));
  showValues("已撤销模拟改值",entry.kind);
};
const tracks=motion || batch || rhythm || mode==="stagger"?fixture.layers:paste?fixture.layers.slice(2):fixture.layers.slice(0,2);
const show=title=>parent.render(title,tracks.map(l=>l.p.data.filter(k=>k.sel).map(k=>Number((25*k.t).toFixed(3)))),
  tracks.map(l=>l.p.data.filter(k=>k.sel).map(k=>mode==="relative"?k.v[0]:k.v)));
window.__adobe_cep__={evalScript(s,cb){
 const send=r=>cb(JSON.stringify(r)),ctx={ok:true,activeComp:true,selectedLayers:tracks.length,selectedKeys:tracks.flatMap(l=>l.p.selectedKeys).length,compName:"片头动画"};
 if(s==="NYAWORKS.runLayerRename()")return send({...ctx,token:"11-1",rows:tracks.map((l,i)=>({index:i+1,id:i+1,name:l.name,selected:true,locked:false}))});
 if(!s.startsWith("NYAWORKS.runLayerTool("))return send(ctx);
 const args=JSON.parse("["+s.slice(s.indexOf("(")+1,-1)+"]"),[key,op]=args;
 if(["removeEffects","removeKeys","removeMasks","removeMarkers","resetTransforms","batchCleanup"].includes(key)){
   if(!location.search.includes("cleanup"))return send({ok:false,reason:"invalid-selection"});
   const result=fixture.call(...args);
   if(result.ok && !result.cleanup)show("模拟清理 · "+result.count+" 项");
   return send(result);
 }
 if(["expressionLibrary","locateExpressions","repairExpressions","bakeExpressions","isolatePaths"].includes(key)){
   const result=fixture.call(...args);
   if(result.ok && op){const request=JSON.parse(op);if(request.op!=="scan" && request.op!=="sync")show("模拟结果 · "+(result.notice==="applied"?"已应用":result.notice||request.op));
     if(!libraryDemo && request.op==="apply" && tracks.some(l=>l.effects.length))parent.renderControls(tracks.filter(l=>l.effects.length),0,tracks);
   }
   return send(result);
 }
 if(["transferExpressions","switchExpressions","removeExpressions"].includes(key)){
   const result=fixture.call(...args);
   if(result.ok && op)show(args[2]==="copy"?"已模拟复制":"模拟更改 "+result.count+" 个属性");
   return send(result);
 }
 if(key==="separateDimensions" && motion){
   tracks.forEach(l=>l.selectedProperties=[l.p,l.scale]);
   const result=fixture.call(key);
   tracks.forEach(l=>l.selectedProperties=[l.p]);
   if(result.ok){show("模拟分离 · 位置分轴与缩放控件");parent.renderControls(tracks);}
   return send(result);
 }
 if(["arrowMotion","typeMotion","numberMotion","fadeMotion","blinkMotion","elasticScale","markerTrigger","stepMotion","universalLoop","wiggle","overshoot","bounceMotion","spinMotion","swingMotion","followMotion","loopMotion"].includes(key) && motion){
   if(key==="arrowMotion" && !fixture.comp.layers)for(const layer of tracks)installArrowMock(fixture.comp,layer);
   const result=fixture.call(...args);
   if(result.ok && op)show(result.count ? "已模拟写入 · "+({arrowMotion:"箭头动画",typeMotion:"打字动画",numberMotion:"数字增长",fadeMotion:"渐隐动画",blinkMotion:"闪烁动画",elasticScale:"一键弹性",universalLoop:"万能循环",stepMotion:"阶梯动画",markerTrigger:"标记触发",wiggle:"随机抖动",overshoot:"惯性回弹",bounceMotion:"弹跳动画",spinMotion:"持续旋转",swingMotion:"摆动动画",followMotion:"延迟跟随",loopMotion:args[2][0]?"往返":"重复"})[key] : "参数未变化");
   if(result.ok && op)parent.renderControls(tracks.filter(l=>l.effects.length),0,tracks);
   return send(result);
 }
 if(batch && key==="valueKeys" && !op){
   const review=fixture.call(...args);
   valueKinds.clear();
   review.rows?.forEach(row=>valueKinds.set(row.kind,names.indexOf(row.property)));
   return send(review);
 }
 if(batch && key==="valueKeys" && op){
   const kind=valueKinds.get(args[2][0]);
   if(kind===undefined || kind<0)return send({ok:false,reason:"invalid-selection"});
   const values=fixture.layers.map(l=>l.selectedProperties[kind]?.data.map(k=>k.v));
   const result=fixture.call(...args);
   if(result.ok && result.count){history.push({kind,values});showValues("已修改 "+result.count+" 个关键帧",kind);}
   return send(result);
 }
 if(!['valueKeys','staggerKeys','pasteOutKeys','pasteRelativeKeys','pasteInKeys','copyKeys','pasteKeys','pasteReversedKeys','reverseKeys','cloneKeys','spaceKeys','curveKeys'].includes(key)) return send({ok:false,reason:'invalid-selection'});
 if(key==='reverseKeys'){
  const selected=tracks.flatMap(l=>l.p.data.filter(x=>x.sel)),ts=selected.map(k=>k.t),sum=Math.min(...ts)+Math.max(...ts);
  selected.forEach(k=>k.t=sum-k.t);
  fixture.layers.forEach(l=>l.p.data.sort((a,b)=>a.t-b.t));
 }
 if(key==='curveKeys' && op==='read')return send({ok:true,count:2,layers:1,curve:[.8,0,.2,1]});
 if(rhythm && key==="copyKeys" && !op){
   fixture.comp.selectedLayers=[tracks[0]];
   const copied=fixture.call(...args);
   fixture.comp.selectedLayers=tracks.slice(1);
   show("已复制源节奏");
   return send(copied);
 }
 const result=fixture.call(...args);
 if(rhythm && key==="copyKeys"){
   if(result.ok && op!=="status")show(op==="clear"?"已清空复制数据":op==="rhythm"?"已套用节奏":"原始选区");
   return send(result);
 }
 if(result.ok && !result.token && op!=='status')show(({staggerKeys:"帧交错已应用",pasteOutKeys:"按各层末尾反向粘贴",pasteRelativeKeys:"相对位置粘贴",pasteInKeys:"按各层入点粘贴",spaceKeys:"帧等距",copyKeys:"帧复制",pasteKeys:"粘贴关键帧",pasteReversedKeys:"反向粘贴",reverseKeys:"帧反向",cloneKeys:"帧克隆",curveKeys:"帧曲线"})[key]);
 send(result);
}};
window.addEventListener("load",()=>{if(batch)showValues("原始选区",0);else show(rhythm?"已复制源节奏":paste?'已复制单层 · 0、6 帧':'原始选区');const id=setInterval(()=>{const b=document.querySelectorAll(".nav-item")[mode==="layers"?4:5];if(b){b.click();clearInterval(id);if(libraryDemo || batch || paste || mode==='curves' || mode==='stagger'){const open=setInterval(()=>{const tool=document.querySelector(libraryDemo?'[data-home-tool=expressionLibrary]':batch?'[data-home-tool=valueKeys]':mode==='stagger'?'[data-home-tool=staggerKeys]':paste?'[data-home-tool=copyKeys]':'[data-home-tool=curveKeys]');if(tool){
  clearInterval(open);tool.click();
  const timing=new URLSearchParams(location.search).get("timing");
  if(mode==="stagger" && ["curve","random"].includes(timing)){
    const activate=()=>{
      const tab=document.querySelector('[data-timing="'+timing+'"]');
      if(tab){tab.click();return true;}
      return false;
    };
    if(!activate()){
      const observer=new MutationObserver(()=>{if(activate())observer.disconnect();});
      observer.observe(document.body,{subtree:true,childList:true});
      setTimeout(()=>observer.disconnect(),4000);
    }
  }
}},100)}}},100)});
})();
