import {evaluateHostScript,type CepEnvironment} from "../host/cepBridge";
import type {ActionResult} from "./types";
import {isCompKey} from "./definitions/compositions";
export type DurationRow={id:number;name:string;frame:number;seconds:number;layers:{name:string;index:number;end:number}[]};
export type Nested={kind:"nested";token:string;shared:number;rows:DurationRow[]};
export type ParentOption={parentId:number;layerId:number;index:number;name:string;layer:string};
export type ParentReview={kind:"parents";childId:number;options:ParentOption[]};
import {validTiming,validSizeReview,type SizeRequest,type SizeReview} from "../compSize/model";
export type TimingRequest=({op:"fps"}|{op:"apply";mode:"set"|"add";unit:"frames"|"seconds"}) & {amount:number;token:string;sync?:boolean};
import {validExport,type ExportRequest,type ExportReview} from "../compExport/model";
import {validGuide,type GuideRequest,type Review} from "../guides/model";
export type CompRequest={op:"selection"}|GuideRequest|ExportRequest|TimingRequest|{op:"nested";token:string}|SizeRequest | {op:"sizeFrame";index:number;token:string} | import("../autoCrop/model").CropRequest |
  {op:"choose";childId:number;parentId:number;layerId:number;index:number} | {op:"targets"};
export type CompResult=Review|ExportReview|SizeReview|{kind:"openCrop"}|Nested|ParentReview|{kind?:"targets";project?:boolean;timeline?:boolean;total?:number;issues?:number;count:number;skipped?:number;name:string;notice?:string;next?:SizeReview};
export function nextFrames(row:DurationRow,mode:"set"|"add",unit:"frames"|"seconds",amount:number){
  const n=unit==="frames"?amount:amount/row.frame;
  return (mode==="add"?Math.round(row.seconds/row.frame):0)+Math.sign(n)*Math.round(Math.abs(n));
}
const id=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>0;
const str=(v:unknown)=>typeof v==="string";
export function validCompResult(r:CompResult){
  if(!r || r.kind==="openCrop")return false;
  if(r.kind==="guides" || r.kind==="exportReview")return false;
  if(r.kind==="size")return validSizeReview(r);
  if(r.kind==="nested")return typeof r.token==="string" && Array.isArray(r.rows) && r.rows.every(validTiming) && Number.isSafeInteger(r.shared) && r.shared>=0 && r.shared<=r.rows.length;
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
