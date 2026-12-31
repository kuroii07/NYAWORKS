export const cleanupMasks={removeEffects:1,removeKeys:2,removeMasks:4,removeMarkers:8,resetTransforms:16,batchCleanup:0} as const;
export type CleanupKey=keyof typeof cleanupMasks;
export const cleanupKeys=Object.keys(cleanupMasks) as CleanupKey[];
export const isCleanup=(key:unknown):key is CleanupKey=>cleanupKeys.some(k=>k===key);
export type CleanupSettings={mask:number;fields:number;selectedOnly:boolean;propertiesOnly?:boolean};
export function cleanupPreview(key:CleanupKey){
  return {op:"scan" as const,mask:cleanupMasks[key],fields:31,selectedOnly:false,propertiesOnly:false};
}
export type CleanupRequest={op:"quick"} | ({op:"scan"} & CleanupSettings) | {op:"apply";token:string;total:number;confirm:true};
export type CleanupReview={
  cleanup:true;key:CleanupKey;token:string;compName:string;options:CleanupSettings;total:number;
  rows:{index:number;name:string;locked:boolean;skipped:number;items:{bit:number;label:string;count:number}[]}[];
};
const natural=(n:number)=>Number.isSafeInteger(n) && n>=0;
export function validCleanupRequest(key:CleanupKey,r:CleanupRequest){
  if(r?.op==="quick")return key!=="batchCleanup" && Object.keys(r).length===1;
  if(r?.op==="apply")return r.confirm===true && typeof r.token==="string" && /^\d+-\d+$/.test(r.token) && natural(r.total) && r.total>0;
  return r?.op==="scan" && natural(r.mask) && r.mask<=63 && (key==="batchCleanup" || r.mask===cleanupMasks[key]) &&
    natural(r.fields) && r.fields<=31 && typeof r.selectedOnly==="boolean" && (r.propertiesOnly===undefined || typeof r.propertiesOnly==="boolean") &&
    (key==="removeKeys" ? !r.selectedOnly || r.propertiesOnly!==false : !r.selectedOnly && !r.propertiesOnly);
}
export function validCleanupReview(data:unknown):data is CleanupReview{
  const r=data as CleanupReview;
  let count=0;
  return r?.cleanup===true && isCleanup(r.key) && typeof r.token==="string" && /^\d+-\d+$/.test(r.token) &&
    typeof r.compName==="string" && validCleanupRequest(r.key,{...r.options,op:"scan"}) &&
    Array.isArray(r.rows) && r.rows.length>0 && r.rows.every(row=>row && natural(row.index) && row.index>0 &&
      typeof row.name==="string" && typeof row.locked==="boolean" && natural(row.skipped) && Array.isArray(row.items) &&
      (!row.locked || !row.items.length) && row.items.every((item:CleanupReview["rows"][number]["items"][number])=>{
        if(!item || ![1,2,4,8,16,32].includes(item.bit) || !(r.options.mask&item.bit) ||
          typeof item.label!=="string" || !natural(item.count) || !item.count)return false;
        count+=item.count;
        return true;
      })) && count===r.total;
}
