import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
export function expressionHost(){
  class CompItem{}
  const comp=Object.assign(new CompItem(),{id:50,name:"Expressions",time:.4,duration:4,frameDuration:.04,workAreaStart:0,workAreaDuration:2,openInViewer(){}});
  const layers=[],undo=[],$={global:{JSON}},app={project:{activeItem:comp},beginUndoGroup:()=>undo.push(1),endUndoGroup:()=>undo.push(0)};
  Object.defineProperties(comp,{numLayers:{get:()=>layers.length},selectedLayers:{get:()=>layers.filter(l=>l.selected)}});comp.layer=i=>layers[i-1];
  const PropertyType={PROPERTY:1,NAMED_GROUP:2,INDEXED_GROUP:3},KeyframeInterpolationType={LINEAR:1,BEZIER:2,HOLD:3};
  runInNewContext(readFileSync("public/host/index.jsx","utf8"),{$,app,CompItem,PropertyType,KeyframeInterpolationType});
  function layer(index){
    const list=[],props=[];
    const l={id:100+index,index,name:"Layer "+index,selected:true,locked:false,enabled:true,solo:false,threeDLayer:index===2,inPoint:0,outPoint:4,numProperties:1};
    const root={propertyIndex:1,matchName:"ADBE Transform Group",name:"Transform",propertyType:2,propertyGroup:()=>l,get numProperties(){return props.length;},property:i=>typeof i==="string"?props.find(p=>p.matchName===i):props[i-1]};
    const effects={get numProperties(){return list.length;},property:i=>list[i-1],addProperty(matchName){
      const ctrl={matchName:matchName+"-0001",value:0,setValue(v){this.value=v;},numKeys:0,expression:""};
      const fx={matchName,name:"",numProperties:1,property:()=>ctrl,remove(){list.splice(list.indexOf(fx),1);}};list.push(fx);return fx;
    }};
    l.property=i=>i==="ADBE Effect Parade"?effects:i===1||i==="ADBE Transform Group"?root:null;
    Object.defineProperty(l,"selectedProperties",{get:()=>props.filter(p=>p.selected)});
    l.props=props;l.effects=list;
    l.add=(matchName="ADBE Opacity",base=100,code="")=>{
      let source=code,on=!!code;const data=[];
      const p={name:matchName,matchName,propertyIndex:props.length+1,propertyDepth:2,propertyType:1,selected:true,canSetExpression:true,canVaryOverTime:true,data,
        propertyGroup:()=>root,get numKeys(){return data.length;},get value(){return base;},
        get expression(){return source;},set expression(s){if(this.failWrite&&s!==code)throw Error("write failed");source=s;on=!!s;},
        get expressionEnabled(){return on;},set expressionEnabled(v){on=v;},
        get expressionError(){return /；|missing|forceError/.test(source)?"Syntax / reference error":"";},
        valueAtTime(t,pre){if(!pre && on && this.expressionError)throw Error(this.expressionError);return !pre && on && typeof base==="number"?base+t*10:base;},
        keyTime:k=>data[k-1].t,keyValue:k=>data[k-1].v,keySelected:k=>!!data[k-1].selected,
        keyInInterpolationType:k=>data[k-1].incoming||1,keyOutInterpolationType:k=>data[k-1].outgoing||1,
        keyInTemporalEase:()=>[{speed:4,influence:50}],keyOutTemporalEase:()=>[{speed:5,influence:50}],keyTemporalAutoBezier:()=>false,keyTemporalContinuous:()=>false,
        setInterpolationTypeAtKey(k,a,b){data[k-1].incoming=a;data[k-1].outgoing=b;},
        setTemporalAutoBezierAtKey(){},setTemporalContinuousAtKey(){},setTemporalEaseAtKey(){},
        keyInSpatialTangent:()=>base.map(()=>0),keyOutSpatialTangent:()=>base.map(()=>0),keySpatialAutoBezier:()=>false,keySpatialContinuous:()=>false,keyRoving:()=>false,
        setSpatialAutoBezierAtKey(){},setSpatialContinuousAtKey(){},setSpatialTangentsAtKey(){},setRovingAtKey(){},
        removeKey:k=>data.splice(k-1,1),setValue(v){base=v;},
        setValueAtTime(t,v){if(this.failKey&&t>.2)throw Error("key failed");const prior=data.find(k=>Math.abs(k.t-t)<.000001);if(prior)prior.v=v;else data.push({t,v});data.sort((a,b)=>a.t-b.t);},
        nearestKeyIndex:t=>data.findIndex(k=>Math.abs(k.t-t)<.000001)+1,setSelectedAtKey(k,v){data[k-1].selected=v;}
      };props.push(p);return p;
    };
    layers.push(l);return l;
  }
  const a=layer(1),b=layer(2);
  const p=a.add(),q=b.add("ADBE Position",[100,200,300]);
  const host=$.global.NYAWORKS;
  const call=(key,request)=>JSON.parse(host.runLayerTool(key,...(request?[JSON.stringify(request)]:[])));
  const scan=(key="expressionLibrary",scope="selection")=>call(key,{op:"scan",scope});
  const apply=(key,review,request)=>call(key,{token:review.token,...request});
  return {comp,app,host,layers,a,b,p,q,undo,call,scan,apply,layer};
}
