export const offsetModes = ["alignIn","alignOut","sequence","stagger","relative","random"] as const;
export type OffsetMode = typeof offsetModes[number];
export type OffsetAnchor = "playhead" | "extreme" | "boundary" | "firstLayer";
export interface OffsetRow {index:number;name:string;inFrame:number;outFrame:number}
export interface OffsetTiming {playhead:number;end:number;display:number}
export interface OffsetSettings {
  mode:OffsetMode;
  anchor:OffsetAnchor;
  amount:number;
  stride:number;
  reverse:boolean;
  seed:number;
}

export function offsetPlan(rows:OffsetRow[], timing:OffsetTiming, settings:OffsetSettings) {
  const {mode, anchor, amount, stride, reverse} = settings;
  if (!rows.length || !Number.isSafeInteger(stride) || stride<1 || stride>99999 ||
    !Number.isSafeInteger(amount) || Math.abs(amount)>99999) throw new RangeError("offset");
  const order = rows.map((_,i)=>i);
  if (reverse) order.reverse();
  const isEnd = mode==="alignOut";
  const align = isEnd || mode==="alignIn";
  const edge = (row:OffsetRow) => isEnd ? row.outFrame : row.inFrame;
  const first = edge(rows[order[0]]);
  let origin = first;
  if (align) {
    if (anchor==="playhead") origin=timing.playhead;
    if (anchor==="boundary") origin=isEnd ? timing.end : 0;
    if (anchor==="extreme") origin=rows.reduce((x,r)=>isEnd ? Math.max(x,edge(r)) : Math.min(x,edge(r)),first);
  }
  let cursor=origin, longest=0, jitter=0, seed=settings.seed;
  const deltas:number[]=Array(rows.length);
  // The host always receives deltas in original timeline order, even for bottom-up runs.
  order.forEach((index,i)=>{
    const row=rows[index];
    const group=Math.floor(i/stride);
    if (i%stride===0) {
      if (i>0) cursor+=longest+amount;
      longest=0;
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      jitter=Math.floor(seed/4294967296*(2*Math.abs(amount)+1))-Math.abs(amount);
    }
    longest=Math.max(longest,row.outFrame-row.inFrame);
    const delta=align ? origin-edge(row)
      : mode==="sequence" ? cursor-row.inFrame
      : mode==="stagger" ? origin+group*amount-row.inFrame
      : mode==="random" ? jitter : group*amount;
    deltas[index]=Math.abs(delta)<1e-7 ? 0 : delta;
  });
  return {deltas,playhead:align && anchor==="playhead"};
}
