export const operations=["add","multiply","set"] as const;
export type ValueRow={index:number;name:string;frame:number;kind:number;property:string;match?:string;dimensions:number;units?:string;min?:number;max?:number;values:number[]};

const validKind=(k:number)=>Number.isInteger(k) && k>=0;
const validAmount=(n:number)=>Number.isFinite(n) && Math.abs(n)<=1000000;
export function isValueRow(r:ValueRow){
  return validKind(r.kind) && Number.isFinite(r.frame) && typeof r.property==="string" &&
    Number.isInteger(r.dimensions) && r.dimensions>=1 && r.dimensions<=4 && Array.isArray(r.values) &&
    r.values.length===r.dimensions && r.values.every(Number.isFinite) &&
    (r.min===undefined || Number.isFinite(r.min)) && (r.max===undefined || Number.isFinite(r.max));
}
export function validEdit(spec:number[],dimensions?:number){
  return Array.isArray(spec) && validKind(spec[0]) && Number.isInteger(spec[1]) &&
    spec[1]>=0 && spec[1]<operations.length && spec.length>=3 && spec.length<=6 &&
    (dimensions===undefined || spec.length===dimensions+2) &&
    spec.slice(2).every(validAmount);
}

export function previewValues(rows:ValueRow[],spec:number[]){
  const [kind,op]=spec;
  let changed=0,invalid=false;
  const items=rows.filter(row=>row.kind===kind).map(row=>{
    const next=row.values.map((n,i)=>op===0?n+spec[i+2]:op===1?n*spec[i+2]:spec[i+2]);
    const bad=next.some(n=>!validAmount(n) || (row.min!==undefined && n<row.min) || (row.max!==undefined && n>row.max));
    if(bad) invalid=true;
    if(next.some((n,i)=>n!==row.values[i])) changed++;
    return {row,next,bad};
  });
  return {items,changed,invalid};
}
