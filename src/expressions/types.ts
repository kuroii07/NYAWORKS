export const expressionUtilities=["expressionLibrary","locateExpressions","repairExpressions","bakeExpressions","isolatePaths"] as const;
export type ExpressionUtility=typeof expressionUtilities[number];
export const isExpressionUtility=(key:unknown):key is ExpressionUtility=>expressionUtilities.some(k=>k===key);
export type ExpressionScope="selection"|"comp";
export type UtilityRow={autoFor?:string;index:number;name:string;property:string;matchName:string;keys:number;type:string;code:string;enabled:boolean;error:string;locked:boolean;candidate:string|null;rule:string;status?:string};
export type UtilityReview={utility:true;key:ExpressionUtility;layerOnly?:boolean;token:string;compName:string;rows:UtilityRow[];scope:ExpressionScope;fps:number;start:number;end:number;maxFrame:number;recoverable:number;notice?:string;sampleTimes?:number[]};
export type UtilityRequest={op:"scan"|"sync"|"apply"|"locate"|"repair"|"bake"|"restore"|"focus";scope?:ExpressionScope;token?:string;picks?:number[];code?:string;expectedType?:string;template?:string;overwrite?:boolean;start?:number;end?:number;step?:number;language?:string};
export type UtilityOptions={utility:UtilityRequest};
export function validUtilityReview(value:unknown):value is UtilityReview {
  const r=value as UtilityReview;
  return !!r && r.utility===true && isExpressionUtility(r.key) && typeof r.token==="string" && /^\d+-\d+$/.test(r.token) && typeof r.compName==="string" && (r.scope==="selection"||r.scope==="comp") && Number.isFinite(r.fps) && r.fps>0 && Number.isSafeInteger(r.start) && r.start>=0 && Number.isSafeInteger(r.end) && r.end>=r.start && Number.isSafeInteger(r.maxFrame) && r.maxFrame>=r.end &&
    (r.layerOnly===undefined || typeof r.layerOnly==="boolean") &&
    (r.sampleTimes===undefined || (Array.isArray(r.sampleTimes) && r.sampleTimes.every(Number.isFinite))) &&
    (r.notice===undefined || ["","applied","baked","restored","repaired","failed","partial"].includes(r.notice)) && Number.isSafeInteger(r.recoverable) && r.recoverable>=0 && Array.isArray(r.rows) && r.rows.every(row=>row && (row.autoFor===undefined || ["breath","spin","fade","counter"].includes(row.autoFor)) && Number.isSafeInteger(row.index) && row.index>0 && Number.isSafeInteger(row.keys) && row.keys>=0 &&
    (row.status===undefined || row.status==="repaired" || row.status==="failed") && [row.name,row.property,row.matchName,row.type,row.code,row.error,row.rule].every(s=>typeof s==="string") && [row.locked,row.enabled].every(b=>typeof b==="boolean") && (row.candidate===null||typeof row.candidate==="string"));
}
