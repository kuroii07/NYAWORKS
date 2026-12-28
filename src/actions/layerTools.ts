import { evaluateHostScript, type CepEnvironment } from "../host/cepBridge";
import type { ActionResult } from "./types";
import { isLayerTool, needsDialog, isPropertyDialog, type PropertyDialogKey, type DialogTool } from "./definitions/layerTools";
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

export type LayerToolReview = {
  token:string;
  compName:string;
} & ({key:Exclude<DialogTool,PropertyDialogKey|"sortLayers"|"offset"|"moveToLayer"|"setDuration"|"scaleKeys"|"distributeLayers"|"gridLayers"|"radialLayers">;rows:LayerRow[]}
  | {key:"scaleKeys";rows:LayerRow[];initialFrames:number;slots:number;count:number}
  | SortReview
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
export type KeyOptions = {keys:"copy"|"clear"|"values"|"ease"|"reverseClone"|"read"} | {keys:"apply";curve:number[]};
export type LayerToolOptions = KeyOptions | {token:string;propertyMask:number}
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
  const r=data as LayerToolReview;
  return !!r && isLayerTool(r.key) && (needsDialog(r.key) || r.key==="mirrorLayers" || r.key==="connectLayers" || r.key==="addMarker") && typeof r.compName==="string" &&
    typeof r.token==="string" && /^\d+-\d+$/.test(r.token) && Array.isArray(r.rows) && r.rows.length>0 && (r.key!=="connectLayers" || r.rows.length>=2) &&
    r.rows.every(row=>row && Number.isSafeInteger(row.index) && row.index>0 && typeof row.name==="string") &&
    (!["gridLayers","radialLayers","distributeLayers"].includes(r.key) || r.rows.length>=2) &&
    (!isPropertyDialog(r.key) || ("values" in r && validPropertyReview(r))) &&
    (r.key!=="sortLayers" || validSortReview(r)) &&
    (r.key!=="scaleKeys" || (Number.isFinite(r.initialFrames) && r.initialFrames>0 &&
      Number.isSafeInteger(r.slots) && r.slots>=2 && Number.isSafeInteger(r.count) && r.count>=r.slots)) &&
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
  const args:(string|number|boolean|number[])[]=[key];
  if (key==="soloLayers" && byLabel) args.push("label");
  let review=needsDialog(key) && !options;
  if (key==="curveKeys" && !options) return {success:true,message:"",data:{count:0}};
  if (key==="copyKeys" && !options) args.push("status");
  else if (options && "keys" in options) {
    if(key==="copyKeys" && ["copy","clear","values","ease"].includes(options.keys)) {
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
      if (!Number.isSafeInteger(options.value) || typeof options.reverse!=="boolean" ||
          (key==="scaleKeys" && options.value<1)) return fail("invalid-selection");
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
