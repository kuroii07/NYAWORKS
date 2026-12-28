(()=>{function sample(){class CompItem {}
  class KeyframeEase { constructor(speed,influence){this.speed=speed;this.influence=influence;} }
  const comp=Object.assign(new CompItem(),{id:11,name:"片头动画",time:2,duration:10,frameDuration:.04,selectedLayers:[]});
  const PropertyType={PROPERTY:1},KeyframeInterpolationType={LINEAR:1,BEZIER:2,HOLD:3};
  const undo=[], $={global:{JSON}},app={project:{activeItem:comp},executeCommand:id=>undo.push(id),beginUndoGroup:()=>undo.push(1),endUndoGroup:()=>undo.push(0)};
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
  return {comp,host,call,layers,frames,undo};
}
localStorage.setItem("nyaworks.updates.lastSeenVersion.v1","0.2.2");
const fixture=sample();
const paste=location.search.includes("paste");
if(paste){
 const [a,b,c,d]=fixture.layers;
 a.p.data.splice(2); a.p.data[1].t=6/25;
 fixture.comp.selectedLayers=[a];fixture.call("copyKeys");
 c.inPoint=15/25; d.inPoint=40/25;
 fixture.comp.selectedLayers=[c,d];
}
const tracks=paste?fixture.layers.slice(2):fixture.layers.slice(0,2);
const show=title=>parent.render(title,tracks.map(l=>l.p.data.filter(k=>k.sel).map(k=>Number((25*k.t).toFixed(3)))));
window.__adobe_cep__={evalScript(s,cb){
 const send=r=>cb(JSON.stringify(r)),ctx={ok:true,activeComp:true,selectedLayers:2,selectedKeys:tracks.flatMap(l=>l.p.selectedKeys).length,compName:"片头动画"};
 if(!s.startsWith("NYAWORKS.runLayerTool("))return send(ctx);
 const args=JSON.parse("["+s.slice(s.indexOf("(")+1,-1)+"]"),[key,op,c,end]=args;
 if(!['alignEndKeys','pasteInKeys','copyKeys','pasteKeys','pasteReversedKeys','reverseKeys','cloneKeys','spaceKeys','scaleKeys','curveKeys'].includes(key)) return send({ok:false,reason:'invalid-selection'});
 if(key==='reverseKeys'){
  const selected=tracks.flatMap(l=>l.p.data.filter(x=>x.sel)),ts=selected.map(k=>k.t),sum=Math.min(...ts)+Math.max(...ts);
  selected.forEach(k=>k.t=sum-k.t);
  fixture.layers.forEach(l=>l.p.data.sort((a,b)=>a.t-b.t));
 }
 if(key==='curveKeys' && op==='read')return send({ok:true,count:2,layers:1,curve:[.8,0,.2,1]});
 const result=fixture.call(...args);
 if(result.ok && !result.token && op!=='status')show(({alignEndKeys:"对齐落点",pasteInKeys:"按各层入点粘贴",spaceKeys:"帧等距",scaleKeys:end?"时间缩放 · 固定末点":"时间缩放 · 固定起点",copyKeys:"帧复制",pasteKeys:"粘贴关键帧",pasteReversedKeys:"反向粘贴",reverseKeys:"帧反向",cloneKeys:"帧克隆",curveKeys:"帧曲线"})[key]);
 send(result);
}};
window.addEventListener("load",()=>{show(paste?'已复制单层 · 0、6 帧':'原始选区');const id=setInterval(()=>{const b=document.querySelectorAll(".nav-item")[5];if(b){b.click();clearInterval(id)}},100)});
})();