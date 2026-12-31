import { bezierAt } from "./bezier";

export type TimingCurve=readonly [number,number,number,number];
export const timingPresets={
  early:[1/3,0,2/3,1/3],
  late:[1/3,2/3,2/3,1],
  ease:[.42,0,.58,1]
} as const;
export type Timing={kind:"even"} | {kind:"curve";curve:TimingCurve} | {kind:"random";seed:number;shuffle:boolean};

// The time ruler runs left to right. Evaluate the delay at equally spaced group ranks.
// Leave a frame for every remaining rank when the user has supplied enough frames.
function curveDelays(count:number,span:number,curve:TimingCurve){
  const result=[0];
  for(let i=1;i<count;i++){
    const at=Math.round(bezierAt(i/(count-1),curve)*span+1e-7);
    result.push(span<count-1?at:Math.min(span-(count-1-i),Math.max(result[i-1]+1,at)));
  }
  return result;
}

function randomDelays(count:number,span:number,seed:number,shuffle:boolean){
  // A stable seed means rerenders and readback after Apply never silently roll a new pattern.
  const pick=(limit:number)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed/4294967296*limit);
  };
  // Sample without replacement, proportional to group count even for huge frame ranges.
  const frames=new Set([0]);
  for(let high=span-Math.min(count-1,span)+1;high<=span;high++){
    const frame=1+pick(high);
    frames.add(frames.has(frame)?high:frame);
  }
  const result=Array.from(frames);
  while(result.length<count) result.push(pick(span+1));
  result.sort((a,b)=>a-b);
  if(shuffle){
    for(let i=count-1;i>0;i--){
      const j=pick(i+1);
      [result[i],result[j]]=[result[j],result[i]];
    }
  }
  return result;
}

export function timingDelays(count:number,amount:number,timing:Timing){
  if(count<2) return [0];
  if(timing.kind==="curve") return curveDelays(count,amount,timing.curve);
  if(timing.kind==="random") return randomDelays(count,amount,timing.seed,timing.shuffle);
  return Array.from({length:count},(_,i)=>i*amount);
}
