import { timingDelays, type Timing } from "./staggerTiming";

export const staggerDirections=["down","up","center","edges"] as const;
export type StaggerDirection=typeof staggerDirections[number];
export const alignDirections=["alignIn","alignOut"] as const;
export type StaggerMode=StaggerDirection | typeof alignDirections[number];
export type KeyAnchor="playhead"|"extreme"|"layer";
export type StaggerRow={
  index:number;name:string;times:number[];low:number;high:number;
  // Exclusive bounds on the shift imposed by each track's nearest unselected keys.
  before:number|null;after:number|null;
};
export function isStaggerRow(row:StaggerRow){
  return [row.low,row.high].every(Number.isFinite) &&
    [row.before,row.after].every(gap=>gap===null || Number.isFinite(gap)) &&
    Array.isArray(row.times) && row.times.length>0 &&
    row.times.every((v,i)=>Number.isFinite(v) && (!i || v>=row.times[i-1]));
}
const epsilon=.0001;
export function staggerPlan(rows:StaggerRow[],direction:StaggerMode,step:number,size:number,keep:boolean,
  anchor:KeyAnchor="extreme",playhead=0,original?:StaggerRow[],timing:Timing={kind:"even"}){
  const groups=Math.ceil(rows.length/size);
  const symmetric=direction==="center" || direction==="edges";
  const delays=timingDelays(symmetric?Math.ceil(groups/2):groups,step,timing);
  const origin=Math.min(...rows.map(row=>row.times[0]));
  const latest=Math.max(...rows.map(row=>row.times[row.times.length-1]));
  const items=rows.map((row,i)=>{
    const group=Math.floor(i/size);
    const edge=Math.min(group,groups-1-group);
    const slot=direction==="down"?group:direction==="up"?groups-1-group:
      direction==="edges"?edge:Math.floor((groups-1)/2)-edge;
    const endKey=row.times[row.times.length-1];
    // Keep offsets relative to the last explicit read, even after repeated Apply.
    const base=keep?(original?.[i]?.times[0] ?? row.times[0]):origin;
    const delta=direction==="alignIn"
      ? (anchor==="playhead"?playhead:anchor==="layer"?row.low:origin)-row.times[0]
      : direction==="alignOut"
        ? (anchor==="playhead"?playhead:anchor==="layer"?Math.ceil(row.high-1e-7)-1:latest)-endKey
        : base+delays[slot]-row.times[0];
    const start=row.times[0]+delta,end=row.times[row.times.length-1]+delta;
    const error=start<row.low-epsilon || end>=row.high-epsilon ? "keysRange" :
      (row.before!==null && delta<=row.before+epsilon) || (row.after!==null && delta>=row.after-epsilon) ?
        "keysConflict":null;
    return {row,delta,start,end,error};
  });
  return {items,groups,delays,symmetric,changed:items.some(item=>Math.abs(item.delta)>epsilon),
    blocked:items.find(item=>item.error)};
}
