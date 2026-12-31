import {evaluateHostScript,type CepEnvironment} from "../host/cepBridge";
import type {ActionResult} from "./types";
import {isCompKey} from "./definitions/compositions";
export type DurationRow={id:number;name:string;frame:number;seconds:number;layers:{name:string;index:number;end:number}[]};
export type Nested={kind:"nested";token:string;shared:number;rows:DurationRow[]};
export type ParentOption={parentId:number;layerId:number;index:number;name:string;layer:string};
export type UsageReview={kind:"usage";selection:string;skipped:number;rows:{id:number;name:string;options:(ParentOption & {locked:boolean})[]}[]};
export type ParentReview={kind:"parents";childId:number;options:ParentOption[]};
import {validTiming,validSizeReview,type OptionsRequest,type SizeRequest,type SizeReview} from "../compSize/model";
export type TimingRequest=({op:"fps"}|{op:"apply";mode:"set"|"add";unit:"frames"|"seconds"}) & {amount:number;token:string;sync?:boolean};
import {validExport,type ExportRequest,type ExportReview} from "../compExport/model";
import {validGuide,type GuideRequest,type Review} from "../guides/model";
export type TrimTool="trimWorkArea"|"endToLayers";
export type TrimReview={kind:"trim";tool:TrimTool;selection:string} & (
  {blocked:"noComp"|"selectLayers"|"range"|"shiftLimit"|"protectedTrim"} |
  {token:string;name:string;frame:number;total:number;start:number;end:number;parents:number;removed:number;
    affected:{name:string;index:number;outside:boolean}[]});
export type CompRequest=OptionsRequest|{op:"trim";token:string}|{op:"visit";selection:string;childId:number;parentId:number;layerId:number;index:number} |
  {op:"padding";before:number;after:number} |{op:"selection"}|GuideRequest|ExportRequest|TimingRequest|{op:"nested";token:string}|SizeRequest | {op:"sizeFrame";index:number;token:string} | import("../autoCrop/model").CropRequest |
  {op:"choose";childId:number;parentId:number;layerId:number;index:number} | {op:"targets"};
export type CompResult=TrimReview|UsageReview|Review|ExportReview|SizeReview|{kind:"openCrop"}|Nested|ParentReview|{kind?:"targets";project?:boolean;timeline?:boolean;total?:number;issues?:number;count:number;skipped?:number;name:string;notice?:string;next?:SizeReview};
export function nextFrames(row:DurationRow,mode:"set"|"add",unit:"frames"|"seconds",amount:number){
  const n=unit==="frames"?amount:amount/row.frame;
  return (mode==="add"?Math.round(row.seconds/row.frame):0)+Math.sign(n)*Math.round(Math.abs(n));
}
const id=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>0;
const str=(v:unknown)=>typeof v==="string";
export function validCompResult(r:CompResult){
  if(!r || r.kind==="openCrop")return false;
  if(r.kind==="guides" || r.kind==="exportReview")return false;
  if(r.kind==="trim"){
    if(!str(r.selection) || !r.selection || (r.tool!=="endToLayers" && r.tool!=="trimWorkArea"))return false;
    if("blocked" in r)return ["noComp","selectLayers","range","shiftLimit","protectedTrim"].includes(r.blocked);
    const count=(v:number)=>Number.isSafeInteger(v)&&v>=0;
    return str(r.token) && !!r.token && str(r.name) && Number.isFinite(r.frame) && r.frame>0 && id(r.total) &&
      count(r.start) && id(r.end) && r.end>r.start && (r.tool==="trimWorkArea"?r.end<=r.total:r.start===0) &&
      count(r.parents) && count(r.removed) && Array.isArray(r.affected) &&
      r.affected.every(l=>l && id(l.index) && str(l.name) && typeof l.outside==="boolean");
  }
  if(r.kind==="size")return validSizeReview(r);
  if(r.kind==="nested")return typeof r.token==="string" && Array.isArray(r.rows) && r.rows.every(validTiming) && Number.isSafeInteger(r.shared) && r.shared>=0 && r.shared<=r.rows.length;
  if(r.kind==="usage")return str(r.selection) && !!r.selection && Number.isSafeInteger(r.skipped) && r.skipped>=0 &&
    Array.isArray(r.rows) && r.rows.every(row=>row && id(row.id) && str(row.name) && Array.isArray(row.options) &&
      row.options.every(p=>p && id(p.parentId) && id(p.layerId) && id(p.index) && str(p.name) && str(p.layer) && typeof p.locked==="boolean"));
  if(r.kind==="parents")return id(r.childId) && Array.isArray(r.options) && r.options.length>0 &&
    r.options.every(p=>p && id(p.parentId) && id(p.layerId) && id(p.index) && str(p.name) && str(p.layer));
  return (r.kind===undefined || (r.kind==="targets" && typeof r.project==="boolean")) && str(r.name) && Number.isSafeInteger(r.count) && r.count>=0 &&
    (r.next===undefined || (r.next?.kind==="size" && validSizeReview(r.next)));
}
export async function executeComposition(key:unknown,request?:CompRequest,env?:CepEnvironment):Promise<ActionResult>{
  const fail=(code:string)=>({success:false,message:"",error:{code}});
  if(!isCompKey(key))return fail("invalid-selection");
  if(key==="autoCrop" && !request)return {success:true,message:"",data:{kind:"openCrop"}};
  const raw=await evaluateHostScript("NYAWORKS.runComposition("+JSON.stringify(key)+","+JSON.stringify(JSON.stringify(request??{}))+")",env);
  try{
    const result=JSON.parse(raw||"null");
    if(result?.ok===false && str(result.reason))return fail(result.reason);
    if(request?.op==="selection")return result?.ok===true && result.kind==="selection" && str(result.selection) && result.selection
      ?{success:true,message:"",data:result}:fail("invalid-host-response");
    if(key==="trimWorkArea" || key==="endToLayers"){
      if(!request ? result?.kind!=="trim" || result.tool!==key : request.op!=="trim" || result?.kind!==undefined)return fail("invalid-host-response");
    }else if(result?.kind==="trim")return fail("invalid-host-response");
    if((result?.kind==="usage")!==(key==="compUsage" && !request))return fail("invalid-host-response");
    if(key==="compGuides")return validGuide(result,request?.op)?{success:true,message:"",data:result}:fail("invalid-host-response");
    if(key==="compExport")return validExport(result,request?.op)?{success:true,message:"",data:result}:fail("invalid-host-response");
    if(key==="autoCrop"){
      const valid=result?.ok===true && request && (
        (request.op==="inspect" && result.kind==="crop" && str(result.token) && Array.isArray(result.rows) &&
          result.rows.every((r:import("../autoCrop/model").Row)=>r && id(r.id) && id(r.width) && id(r.height) && id(r.frames) && str(r.name))) ||
        (request.op==="render" && result.kind==="cropFrames" && str(result.token) && Array.isArray(result.paths) &&
          result.paths.length>0 && result.paths.length<=6 && result.paths.every(str)) ||
        (request.op==="crop" && result.kind==="cropped" && id(result.count)) ||
        (request.op==="clear" && result.kind==="cleared"));
      return valid?{success:true,message:"",data:result}:fail("invalid-host-response");
    }
    if(key==="compOptions" && (request ? (request.op!=="options" && request.op!=="match") || result?.kind!==undefined || !(result?.count>0) : result?.kind!=="size"))return fail("invalid-host-response");
    if(key==="compSize" && (request?.op==="sizeFrame" || request?.op==="clear")){
      const valid=result?.ok===true && (request.op==="clear"?result.kind==="cleared":result.kind==="sizeFrame" && str(result.path));
      return valid?{success:true,message:"",data:result}:fail("invalid-host-response");
    }
    if(key==="compDuration" || key==="compFps"){
      const expected=!request?"size":request.op==="targets"?"targets":request.op==="nested"?"nested":undefined;
      if(result?.kind!==expected || (request?.op==="nested" && result?.token!==request.token))return fail("invalid-host-response");
    }
    if(key==="compSize" && (request ? result?.kind!==undefined || result?.count<1 : result?.kind!=="size"))return fail("invalid-host-response");
    if(result?.ok===true && validCompResult(result))return {success:true,message:"",data:result};
  }catch{}
  return fail("invalid-host-response");
}
