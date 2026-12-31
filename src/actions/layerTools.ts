import { isCleanup,cleanupPreview,validCleanupRequest,validCleanupReview,type CleanupKey,type CleanupReview,type CleanupRequest } from "./cleanup";
import { isExpressionUtility,validUtilityReview,type UtilityOptions,type UtilityReview } from "../expressions/types";
import { evaluateHostScript, type CepEnvironment } from "../host/cepBridge";
import type { ActionResult } from "./types";
import { isExpression, type ExpressionKey, isMotion, type MotionKey, isLayerTool, needsDialog, isPropertyDialog, type PropertyDialogKey, type DialogTool } from "./definitions/layerTools";
import { isValueRow, validEdit, type ValueRow } from "../layers/keyValues";
import { isStaggerRow, type StaggerRow } from "../layers/stagger";
import type { OffsetRow, OffsetTiming } from "../layers/offset";

import { LANGUAGE_IDS, type LanguageId } from "../i18n/languages";

export const connectionModes=["chain","radial","loop"] as const;
export const connectionPaths=["line","elbow","curve"] as const;
export const connectionDefaults={width:3,color:"#FFFFFF",dash:12,gap:8};
export const validSize=(value:number)=>Number.isFinite(value) && value>=0.1 && value<=1000;
export const validStroke=(color:string)=>typeof color==="string" && /^#[0-9a-f]{6}$/i.test(color);

type LayerRow = {index:number;name:string};
export const validMirrorOffset=(n:number)=>Number.isFinite(n) && Math.abs(n)<=30000 && Math.round(n*100)/100===n;
export const markerModes=["edit","interval","in","out","copy","copyIn"] as const;
export type MarkerShortcut="edit"|"batch"|"remove";
export function markerShortcut(event:{shiftKey?:boolean;altKey?:boolean;ctrlKey?:boolean;metaKey?:boolean}):MarkerShortcut|undefined {
  if (event.altKey) return "batch";
  if (event.shiftKey) return "edit";
  if (event.ctrlKey || event.metaKey) return "remove";
}
type PropertyValues=(number|number[]|null)[];
export type PropertyReview={key:PropertyDialogKey;rows:LayerRow[];values:PropertyValues;selectedMask:number;
  counts?:number[];other?:PropertyValues;mixedMask?:number};

function validPropertyReview(r:PropertyReview) {
  const validValues=(list?:PropertyValues)=>Array.isArray(list) && list.length===5 && list.some(v=>v!==null) &&
    list.every((v,i)=>v===null || (i<3 ? Array.isArray(v) && v.length===2 && v.every(Number.isFinite) : Number.isFinite(v)));
  if (!Number.isInteger(r.selectedMask) || r.selectedMask<0 || r.selectedMask>31 || !validValues(r.values)) return false;
  if (r.key==="copyProperties") return r.rows.length===1;
  if (!Array.isArray(r.counts) || r.counts.length!==5 ||
      !r.counts.every(n=>Number.isInteger(n) && n>=0 && n<=r.rows.length) ||
      typeof r.mixedMask!=="number" || !Number.isInteger(r.mixedMask) || r.mixedMask<0 || r.mixedMask>31) return false;
  return r.key!=="swapProperties" || (r.rows.length===2 && validValues(r.other) &&
    r.other!.every((v,i)=>(v===null)===(r.values[i]===null)));
}

type SortReview = {key:"sortLayers";rows:LayerRow[];orders:number[][][]};
function validSortReview({orders,rows}:SortReview) {
  return rows.length>=2 && Array.isArray(orders) && orders.length===9 &&
    orders.every((directions,mode)=>Array.isArray(directions) && directions.length===(mode===5?1:2) &&
      directions.every(order=>Array.isArray(order) && order.length===rows.length &&
        order.every(i=>Number.isSafeInteger(i) && i>=0 && i<rows.length) && new Set(order).size===rows.length));
}

export function validMotion(key:MotionKey,values:number[]){
  if(!Array.isArray(values) || !values.every(Number.isFinite))return false;
  const within=(i:number,min:number,max:number)=>values[i]>=min && values[i]<=max;
  const whole=(i:number,min:number,max:number)=>Number.isInteger(values[i]) && within(i,min,max);
  if(key==="arrowMotion")return values.length===6 && whole(4,0,12) && whole(5,0,12) && whole(0,1,10000) && whole(1,0,10000) && within(2,1,200) && within(3,1,500);
  if(key==="typeMotion")return values.length===3 && whole(0,1,500) && whole(1,0,10000) && whole(2,0,2);
  if(key==="numberMotion")return values.length===5 && within(0,-9999999,9999999) && within(1,-9999999,9999999) && whole(2,1,10000) && whole(3,0,4) && whole(4,0,1);
  if(key==="fadeMotion")return values.length===2 && whole(0,0,10000) && whole(1,0,10000) && values[0]+values[1]>0;
  if(key==="blinkMotion")return values.length===4 && within(0,.1,30) && whole(1,0,10000) && within(2,0,100) && within(3,1,99);
  const [hz,amp,decay]=values;
  if(key==="elasticScale")return values.length===4 && hz>=.1 && hz<=30 && amp>=0 && amp<=200 &&
    Math.abs(values[2])<=36000 && Number.isInteger(values[3]) && values[3]>=0 && values[3]<=3;
  if(key==="universalLoop" && values.length===1)return hz===0 || hz===1;
  if(key==="universalLoop")return values.length===3 && Number.isInteger(hz) && hz>=1 &&
    Number.isInteger(amp) && amp>hz && (decay===0 || decay===1);
  if(key==="stepMotion")return values.length===1 && Number.isInteger(hz) && hz>=1 && hz<=10000;
  if(key==="markerTrigger")return values.length===2 && Number.isInteger(hz) && hz>=1 && Number.isInteger(amp) && Math.abs(amp)<=100000;
  if(key==="spinMotion")return values.length===2 && hz>=0 && hz<=36000 && (amp===0 || amp===1);
  if(key==="swingMotion")return values.length===4 && hz>=.1 && hz<=30 && amp>=0 && amp<=10000 &&
    Math.abs(decay)<=36000 && Number.isInteger(values[3]) && values[3]>=0 && values[3]<=3;
  if(key==="followMotion")return values.length===3 && Number.isSafeInteger(hz) && hz>0 && amp>=0 && amp<=100000 && decay>=0 && decay<=100;
  if(key==="loopMotion")return values.length===1 && (hz===0 || hz===1);
  return hz>=.1 && hz<=30 && (key==="wiggle" ? values.length===2 && amp>=0 && amp<=10000 :
    values.length===3 && amp>=0 && amp<=100 && decay>=.1 && decay<=30);
}
export type MotionRow=LayerRow & {property:string;sample?:string;fps?:number;media?:boolean;seconds?:number;until?:number;keys:number;position?:boolean;axes?:number;markers?:number;sourceOnly?:boolean;prior:number[]|null;linked:boolean;fixed:boolean};
type ExpressionSource={name:string;property:string;sample:string;enabled:boolean};
export type ExpressionRow=LayerRow & ExpressionSource & {original:boolean;compatible:boolean;invalid:boolean};
export type ExpressionReview={key:ExpressionKey;rows:ExpressionRow[];clip:ExpressionSource|null;saved:ExpressionRow[]};
export const expressionCommands={
  transferExpressions:["copy","paste","replace"],switchExpressions:["enable","disable","restore"],removeExpressions:["remove"]
} as const;
export type ExpressionCommand=typeof expressionCommands[ExpressionKey][number];
function validExpressionReview(r:ExpressionReview){
  const source=(v:ExpressionSource)=>v && typeof v.name==="string" && typeof v.property==="string" &&
    typeof v.sample==="string" && typeof v.enabled==="boolean";
  return Array.isArray(r.saved) && (!r.saved.length || r.key==="switchExpressions") && (r.rows.length>0 || r.saved.length>0) &&
    (r.clip===null || (r.key==="transferExpressions" && source(r.clip))) && [...r.rows,...r.saved].every(row=>source(row) && Number.isSafeInteger(row.index) && row.index>0 &&
      typeof row.original==="boolean" && typeof row.invalid==="boolean" && typeof row.compatible==="boolean");
}
export type LayerToolReview = CleanupReview | UtilityReview | {
  token:string;
  compName:string;
} & ({key:Exclude<DialogTool,CleanupKey|ExpressionKey|import("../expressions/types").ExpressionUtility|MotionKey|PropertyDialogKey|"valueKeys"|"staggerKeys"|"sortLayers"|"offset"|"moveToLayer"|"setDuration"|"distributeLayers"|"gridLayers"|"radialLayers">;rows:LayerRow[]}
  | ExpressionReview
  | {key:MotionKey;rows:MotionRow[]}
  | SortReview
  | {key:"valueKeys";rows:ValueRow[]}
  | {key:"staggerKeys";rows:StaggerRow[];display:number;playhead:number}
  | PropertyReview
  | {key:"setDuration";rows:LayerRow[];frameDuration:number;initialFrames:number}
  | {key:"moveToLayer";rows:LayerRow[];destinations:LayerRow[]}
  | {key:"mirrorLayers";rows:LayerRow[]}
  | {key:"gridLayers"|"radialLayers";rows:LayerRow[]}
  | {key:"distributeLayers";rows:LayerRow[]}
  | {key:"connectLayers";rows:LayerRow[]}
  | {key:"addMarker";rows:LayerRow[];mode:"edit"|"batch";sourceCount:number;
     common:{comment:string|null;label:number|null;frames:number|null}}
  | {key:"offset";rows:OffsetRow[];timing:OffsetTiming});
export type KeyOptions = {keys:"copy"|"clear"|"values"|"ease"|"rhythm"|"reverseClone"|"read"} | {keys:"apply";curve:number[]};
export type LayerToolOptions = {expressionPreview:true} | {cleanup:CleanupRequest} | UtilityOptions | {token:string;expression:ExpressionCommand;picks:number[]} | {token:string;motion:number[]} | KeyOptions | {token:string;edit:number[]} | {token:string;stagger:number[];atPlayhead?:boolean} | {token:string;propertyMask:number}
  | {token:string;value:number;reverse:boolean}
  | {mirror:"settings"}
  | {mirror:"create";token:string;axis:"x"|"y";linked:boolean;reference:number;offset?:number}
  | {arrange:"gridLayers";token:string;columns:number;gapX:number;gapY:number;center:boolean}
  | {arrange:"radialLayers";token:string;radius:number;start:number;sweep:number;outward:boolean}
  | {distribution:"apply";token:string;axis:"x"|"y";mode:"equal"|"fixed";spacing:number}
  | {connection:"settings"}
  | {connection:"create";token:string;mode:typeof connectionModes[number];path:typeof connectionPaths[number];
      center:number;color:string;width:number;dash:number;gap:number}
  | {marker:MarkerShortcut}
  | {marker:"apply";token:string;mode:typeof markerModes[number];comment:string|null;label:number;frames:number;step:number;count:number;numberStart?:string}
  | {token:string;deltas:number[];playhead:boolean};

export function isToolReview(data:unknown):data is LayerToolReview {
  if((data as CleanupReview)?.cleanup || isCleanup((data as CleanupReview)?.key))return validCleanupReview(data);
  if(validUtilityReview(data))return true;
  const r=data as Exclude<LayerToolReview,CleanupReview|UtilityReview>;
  return !!r && isLayerTool(r.key) && (needsDialog(r.key) || r.key==="removeExpressions" || r.key==="mirrorLayers" || r.key==="connectLayers" || r.key==="addMarker") && typeof r.compName==="string" &&
    typeof r.token==="string" && /^\d+-\d+$/.test(r.token) && Array.isArray(r.rows) && (r.rows.length>0 || r.key==="switchExpressions") && (r.key!=="connectLayers" || r.rows.length>=2) &&
    r.rows.every(row=>row && Number.isSafeInteger(row.index) && row.index>0 && typeof row.name==="string") &&
    (!["gridLayers","radialLayers","distributeLayers"].includes(r.key) || r.rows.length>=2) &&
    (!isPropertyDialog(r.key) || ("values" in r && validPropertyReview(r))) &&
    (!isExpression(r.key) || ("saved" in r && validExpressionReview(r))) &&
    (!isMotion(r.key) || (r.rows as MotionRow[]).every(row=>typeof row.property==="string" && Number.isSafeInteger(row.keys) &&
      row.keys>=0 && (row.sample===undefined || typeof row.sample==="string") &&
      (row.fps===undefined || (Number.isFinite(row.fps) && row.fps>0)) && (r.key!=="universalLoop" || (!!row.media===!!(r.rows[0] as MotionRow).media &&
        (!row.media || (Number.isFinite(row.seconds) && row.seconds!>0 && Number.isFinite(row.until) && row.until!>0)) &&
        (!row.prior || row.prior.length===(row.media?1:3)))) && (r.key!=="markerTrigger" || (Number.isSafeInteger(row.markers) && (row.markers||0)>0)) &&
      (r.key!=="elasticScale" || row.axes===2 || row.axes===3) && typeof row.linked==="boolean" && typeof row.fixed==="boolean" && (row.prior===null || validMotion(r.key as MotionKey,row.prior)))) &&
    (r.key!=="valueKeys" || r.rows.every(isValueRow)) &&
    (r.key!=="staggerKeys" || (r.rows.length>=2 && Number.isFinite(r.display) && Number.isFinite(r.playhead) && r.rows.every(isStaggerRow))) &&
    (r.key!=="sortLayers" || validSortReview(r)) &&
    (r.key!=="addMarker" || ((r.mode==="batch" || r.mode==="edit") && Number.isSafeInteger(r.sourceCount) &&
      !!r.common && (r.common.comment===null || typeof r.common.comment==="string") &&
      (r.common.frames===null || Number.isSafeInteger(r.common.frames)) &&
      (r.common.label===null || Number.isSafeInteger(r.common.label)))) &&
    (r.key!=="setDuration" || (Number.isFinite(r.frameDuration) && r.frameDuration>0 &&
      Number.isSafeInteger(r.initialFrames) && r.initialFrames>0)) &&
    (r.key!=="moveToLayer" || (Array.isArray(r.destinations) && r.destinations.length>0 &&
      r.destinations.every(row=>row && Number.isSafeInteger(row.index) && row.index>0 && typeof row.name==="string"))) &&
    (r.key!=="offset" || (!!r.timing && Number.isFinite(r.timing.playhead) && Number.isFinite(r.timing.display) &&
      Number.isFinite(r.timing.end) && r.timing.end>0 &&
      r.rows.every(row=>Number.isFinite(row.inFrame) && Number.isFinite(row.outFrame))));
}

export async function executeLayerTool(key:unknown, options?:LayerToolOptions, env?:CepEnvironment, byLabel=false, language:LanguageId="zh-CN"):Promise<ActionResult> {
  const fail=(code:string)=>({success:false,message:"Layer tool unavailable",error:{code}});
  if (!isLayerTool(key)) return fail("invalid-selection");
  if(isCleanup(key)){
    if(options && !("cleanup" in options))return fail("invalid-selection");
    const request:CleanupRequest=options?options.cleanup:key==="batchCleanup"?cleanupPreview(key):{op:"quick"};
    if(!validCleanupRequest(key,request))return fail("invalid-selection");
    const raw=await evaluateHostScript("NYAWORKS.runLayerTool("+JSON.stringify(key)+","+JSON.stringify(JSON.stringify(request))+")",env);
    try{
      const data=JSON.parse(raw||"null");
      if(data?.ok===false && typeof data.reason==="string")return fail(data.reason);
      if(data?.ok!==true)return fail("invalid-host-response");
      if(request.op==="scan"){
        const propertiesOnly=key==="removeKeys" && request.propertiesOnly!==false;
        if(!validCleanupReview(data) || data.key!==key || data.options.mask!==request.mask ||
          data.options.fields!==request.fields || data.options.selectedOnly!==request.selectedOnly ||
          data.options.propertiesOnly!==propertiesOnly)return fail("invalid-host-response");
      }else if(data.cleanup || !Number.isSafeInteger(data.count) || data.count<0 ||
        !Number.isSafeInteger(data.skipped) || data.skipped<0 ||
        (request.op==="apply" && data.count!==request.total))return fail("invalid-host-response");
      return {success:true,message:"",data};
    }catch{}
    return fail("invalid-host-response");
  }
  if(options && "cleanup" in options)return fail("invalid-selection");
  if(isExpressionUtility(key)){
    if(options && !("utility" in options))return fail("invalid-selection");
    const request:UtilityOptions["utility"]=options && "utility" in options?{...options.utility,language}: {op:"scan",language};
    const raw=await evaluateHostScript("NYAWORKS.runLayerTool("+JSON.stringify(key)+","+JSON.stringify(JSON.stringify(request))+")",env);
    try{
      const data=JSON.parse(raw||"null");
      if(data?.ok===false)return fail(typeof data.reason==="string"?data.reason:"invalid-host-response");
      if(key==="expressionLibrary" && request.op==="sync" && data?.ok===true && data.unchanged===true && data.token===request.token)return {success:true,message:""};
      if(data?.ok===true && ((validUtilityReview(data) && data.key===key) || ((request.op==="locate" || key==="isolatePaths") && !data.utility && Number.isSafeInteger(data.count) && data.count>=0)))return {success:true,message:"",data};
    }catch{}
    return fail("invalid-host-response");
  }
  if(options && "utility" in options)return fail("invalid-selection");
  const args:(string|number|boolean|number[])[]=[key];
  if (key==="soloLayers" && byLabel) args.push("label");
  let review=(needsDialog(key) && !options) || (key==="valueKeys" && options===undefined);
  if (key==="curveKeys" && !options) return {success:true,message:"",data:{count:0}};
  if(options && "expressionPreview" in options && (key!=="removeExpressions" || options.expressionPreview!==true))return fail("invalid-selection");
  if(isExpression(key)){
    if(key==="removeExpressions" && options===undefined){
      args.push("quick");
      review=false;
    }else if(options && "expressionPreview" in options){
      review=true;
    }else if(options!==undefined){
      if(!options || !("expression" in options) || typeof options.token!=="string" || !/^\d+-\d+$/.test(options.token) ||
        !expressionCommands[key].some(c=>c===options.expression) || !Array.isArray(options.picks) || !options.picks.length ||
        (options.expression==="copy" && options.picks.length!==1) ||
        !options.picks.every((v,i,a)=>Number.isSafeInteger(v) && v>=0 && (!i || a[i-1]<v)))return fail("invalid-selection");
      args.push(options.token,options.expression,options.picks);
    }
  } else if(options && ("expression" in options || "expressionPreview" in options))return fail("invalid-selection");
  else if(isMotion(key)){
    if(options!==undefined){
      if(!options || !("motion" in options) || typeof options.token!=="string" ||
        !/^\d+-\d+$/.test(options.token) || !validMotion(key,options.motion))return fail("invalid-selection");
      if(!LANGUAGE_IDS.includes(language))return fail("invalid-selection");
      args.push(options.token,options.motion,language);
    }
  } else if(options && "motion" in options)return fail("invalid-selection");
  else if (key==="valueKeys") {
    if(options!==undefined){
      if(!options || !("edit" in options) || typeof options.token!=="string" ||
        !/^\d+-\d+$/.test(options.token) || !validEdit(options.edit)) return fail("invalid-selection");
      args.push(options.token,options.edit);
    }
  } else if(options && "edit" in options) return fail("invalid-selection");
  else if (key==="staggerKeys") {
    if(options!==undefined){
      if(!options || !("stagger" in options) || !/^\d+-\d+$/.test(options.token) ||
        !Array.isArray(options.stagger) || options.stagger.length<2 || !options.stagger.every(Number.isFinite))
        return fail("invalid-selection");
      args.push(options.token,options.stagger);
      if(options.atPlayhead) args.push(true);
    }
  } else if(options && "stagger" in options) return fail("invalid-selection");
  else if (key==="copyKeys" && !options) args.push("status");
  else if (options && "keys" in options) {
    if(key==="copyKeys" && ["copy","clear","values","ease","rhythm"].includes(options.keys)) {
      if(options.keys!=="copy") args.push(options.keys);
    } else if(key==="cloneKeys" && options.keys==="reverseClone") args.push(options.keys);
    else if(key==="curveKeys" && options.keys==="read") args.push("read");
    else if(key==="curveKeys" && options.keys==="apply" && Array.isArray(options.curve) &&
      options.curve.length===4 && options.curve.every(Number.isFinite)) args.push("apply",options.curve);
    else return fail("invalid-selection");
  } else if (isPropertyDialog(key)) {
    if (options!==undefined) {
      if (!options || !("propertyMask" in options) || !Number.isInteger(options.propertyMask) ||
          options.propertyMask<1 || options.propertyMask>31 || typeof options.token!=="string" ||
          !/^\d+-\d+$/.test(options.token)) return fail("invalid-selection");
      args.push(options.token,options.propertyMask,false);
    }
  } else if (options && "propertyMask" in options) return fail("invalid-selection");
  else if (key==="gridLayers" || key==="radialLayers") {
    if (!LANGUAGE_IDS.includes(language)) return fail("invalid-selection");
    if (options===undefined) args.push("settings",language);
    else if (!options || !("arrange" in options) || options.arrange!==key ||
      typeof options.token!=="string" || !/^\d+-\d+$/.test(options.token)) return fail("invalid-selection");
    else if (options.arrange==="gridLayers") {
      const {columns,gapX,gapY,center}=options;
      if (!Number.isSafeInteger(columns) || columns<1 || typeof center!=="boolean" ||
          ![gapX,gapY].every(n=>Number.isFinite(n) && Math.abs(n)<=10000)) return fail("invalid-selection");
      args.push(options.token,[columns,gapX,gapY,Number(center)],language);
    } else {
      const {radius,start,sweep,outward}=options;
      if (![radius,start,sweep].every(Number.isFinite) || radius<=0 || radius>100000 ||
          Math.abs(start)>360 || !sweep || Math.abs(sweep)>360 || typeof outward!=="boolean") return fail("invalid-selection");
      args.push(options.token,[radius,start,sweep,Number(outward)],language);
    }
  } else if (options && "arrange" in options) return fail("invalid-selection");
  else if (key==="distributeLayers") {
    if (!LANGUAGE_IDS.includes(language)) return fail("invalid-selection");
    if (!options) args.push("settings",language);
    else if (!("distribution" in options) || options.distribution!=="apply" || typeof options.token!=="string" || !/^\d+-\d+$/.test(options.token) ||
        (options.axis!=="x" && options.axis!=="y") || (options.mode!=="equal" && options.mode!=="fixed") ||
        !Number.isFinite(options.spacing) || options.spacing< -10000 || options.spacing>10000) return fail("invalid-selection");
    else args.push(options.token,[options.axis==="x"?0:1,options.mode==="fixed"?1:0,options.spacing],language);
  } else if (options && "distribution" in options) return fail("invalid-selection");
  else if (key==="mirrorLayers") {
    if (!LANGUAGE_IDS.includes(language)) return fail("invalid-selection");
    if (options===undefined) args.push("quick",[0,0,-1],language);
    else if (!options || !("mirror" in options)) return fail("invalid-selection");
    else if (options.mirror==="settings") {
      review=true;
      args.push("settings");
    } else {
      const {token,axis,linked,reference,offset=0}=options;
      if (options.mirror!=="create" || typeof token!=="string" || !/^\d+-\d+$/.test(token) ||
          (axis!=="x" && axis!=="y") || typeof linked!=="boolean" ||
          !validMirrorOffset(offset) || !Number.isSafeInteger(reference) || reference< -1) return fail("invalid-selection");
      const spec=[axis==="x"?0:1,Number(linked),reference];
      if (offset) spec.push(offset);
      args.push(token,spec,language);
    }
  } else if (options && "mirror" in options) return fail("invalid-selection");
  else if (key==="connectLayers") {
    if (!LANGUAGE_IDS.includes(language)) return fail("invalid-selection");
    if (options===undefined) {
      args.push("quick",[0,0,0,0xffffff,connectionDefaults.width,0,0],language);
    } else if (!options || !("connection" in options)) return fail("invalid-selection");
    else if (options.connection==="settings") {
      review=true;
      args.push("settings");
    } else {
      const {token,mode,path,center,color,width,dash,gap}=options;
      const m=connectionModes.indexOf(mode),p=connectionPaths.indexOf(path);
      if (options.connection!=="create" || typeof token!=="string" || !/^\d+-\d+$/.test(token) ||
          m<0 || p<0 || !Number.isSafeInteger(center) || center<0 || !validStroke(color) ||
          !validSize(width) || !((dash===0 && gap===0) || (validSize(dash) && validSize(gap)))) return fail("invalid-selection");
      args.push(token,[m,p,center,parseInt(color.slice(1),16),width,dash,gap],language);
    }
  } else if (options && "connection" in options) {
    return fail("invalid-selection");
  } else if (options && "marker" in options) {
    if (key!=="addMarker") return fail("invalid-selection");
    if (options.marker==="apply") {
      const {token,mode,label,frames,step,count,comment}=options;
      const index=markerModes.indexOf(mode);
      if (index<0 || !/^\d+-\d+$/.test(token) || ![label,frames,step,count].every(Number.isSafeInteger) ||
          (comment!==null && typeof comment!=="string")) return fail("invalid-selection");
      const argsList=[index,label,frames,step,count,Number(comment===null)];
      if (options.numberStart!==undefined) {
        const start=options.numberStart;
        if (mode!=="interval" || typeof start!=="string" || !/^\d{1,6}$/.test(start)) return fail("invalid-selection");
        argsList.push(Number(start),start.length);
      }
      args.push(token,argsList,encodeURIComponent(comment ?? ""));
    } else {
      if (!["edit","batch","remove"].includes(options.marker)) return fail("invalid-selection");
      review=options.marker!=="remove";
      args.push(options.marker);
    }
  } else if (options!==undefined) {
    if (!options || !needsDialog(key) || typeof options.token!=="string" || !/^\d+-\d+$/.test(options.token)) return fail("invalid-selection");
    if ("deltas" in options) {
      if (key!=="offset" || !Array.isArray(options.deltas) || !options.deltas.length ||
          !options.deltas.every(Number.isFinite) || typeof options.playhead!=="boolean") return fail("invalid-selection");
      args.push(options.token,options.deltas,options.playhead ? "playhead" : "fixed");
    } else {
      if (!Number.isSafeInteger(options.value) || typeof options.reverse!=="boolean") return fail("invalid-selection");
      args.push(options.token,options.value,options.reverse);
    }
  }
  const raw=await evaluateHostScript("NYAWORKS.runLayerTool("+args.map(a=>JSON.stringify(a)).join(",")+")",env);
  if (!raw) return fail("host-unavailable");
  try {
    const data=JSON.parse(raw);
    if (data?.ok===false && typeof data.reason==="string") return {
      ...fail(data.reason),error:{code:data.reason,detail:data.layer ? "#"+data.layer+" "+(data.property || "") : undefined}
    };
    if (data?.ok===true && (review ? isToolReview(data) && data.key===key :
      Number.isSafeInteger(data.count) && data.count>=0)) return {success:true,message:"Layer tool",data};
  } catch { /* Invalid response from CEP */ }
  return fail("invalid-host-response");
}
