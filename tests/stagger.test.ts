import {describe,it,expect} from "vitest";
import {staggerPlan,type StaggerDirection} from "../src/layers/stagger";
import {timingDelays,timingPresets,type Timing} from "../src/layers/staggerTiming";
const rows=[2,4,6,8,10,12].map((frame,i)=>({index:i+1,name:"L"+i,times:[frame,frame+6],low:0,high:90,before:null,after:null}));
describe("stagger timing",()=>{
  const curve:Timing={kind:"curve",curve:timingPresets.early};
  const random:Timing={kind:"random",shuffle:true,seed:473};
  it("places grouped starts on a Bézier over the full span",()=>{
    expect(timingDelays(6,20,curve)).toEqual([0,1,3,7,13,20]);
    expect(timingDelays(6,20,{kind:"curve",curve:timingPresets.late})).toEqual([0,7,13,17,19,20]);
    expect(timingDelays(6,30,curve)).toEqual([0,1,5,11,19,30]);
    expect(timingDelays(3,20,{kind:"curve",curve:timingPresets.ease})).toEqual([0,10,20]);
    expect(timingDelays(1,30,curve)).toEqual([0]);
    expect(timingDelays(6,3,curve)).toEqual([0,0,0,1,2,3]);
  });
  it("keeps both ends and prevents avoidable repeated frames at extreme control points",()=>{
    for(const span of [1,5,8,20,500]) for(const count of [2,3,6,10]){
      const d=timingDelays(count,span,{kind:"curve",curve:[0,0,.1,0]});
      expect(d[0]).toBe(0);
      expect(d[count-1]).toBe(span);
      expect(d.every((v,i)=>Number.isInteger(v) && (!i || (span>=count-1?v>d[i-1]:v>=d[i-1])))).toBe(true);
    }
  });
  it("handles partial groups, symmetry, reverse order and shifted originals",()=>{
    const plan=(mode:"down"|"up"|"center"|"edges",size=1,keep=false)=>
      staggerPlan(rows,mode,20,size,keep,"extreme",0,rows,curve).items.map(item=>item.start);
    expect(plan("center")).toEqual([22,7,2,2,7,22]);
    expect(plan("edges")).toEqual([2,7,22,22,7,2]);
    expect(plan("up",2)).toEqual([22,22,7,7,2,2]);
    expect(plan("down",2,true)).toEqual([2,4,11,13,30,32]);
    expect(staggerPlan(rows.slice(0,5),"down",20,2,false,"extreme",0,rows,curve).items.map(i=>i.start)).toEqual([2,2,7,7,22]);
  });
  it("keeps random starts bounded, distinct when possible, stable across reads and grouped",()=>{
    for(const span of [1,2,5,10,20,1e9]) for(const count of [2,4,6,10]){
      const d=timingDelays(count,span,random);
      expect(d).toEqual(timingDelays(count,span,random));
      expect(Math.min(...d)).toBe(0);
      expect(new Set(d).size).toBe(Math.min(span+1,count));
      expect(d.every(v=>v>=0 && v<=span && Number.isSafeInteger(v))).toBe(true);
      expect(timingDelays(count,span,{...random,shuffle:false})).toEqual([...d].sort((a,b)=>a-b));
    }
    expect(timingDelays(6,20,random)).not.toEqual(timingDelays(6,20,{...random,seed:78}));
    const a=staggerPlan(rows,"down",20,2,false,"extreme",0,rows,random);
    const moved=a.items.map(({row,delta})=>({...row,times:row.times.map(v=>v+delta)}));
    expect(moved[0].times).toEqual(moved[1].times);
    expect(staggerPlan(moved,"down",20,2,false,"extreme",0,rows,random).changed).toBe(false);
  });
  it("preflights the actual curve and random positions",()=>{
    for(const timing of [curve,random]){
      const bounded=rows.map(r=>({...r,high:9}));
      expect(staggerPlan(bounded,"down",20,1,false,"extreme",0,rows,timing).blocked?.error).toBe("keysRange");
      const blocked=rows.map(r=>({...r,after:.1,before:-.1}));
      expect(staggerPlan(blocked,"down",20,1,false,"extreme",0,rows,timing).blocked?.error).toBe("keysConflict");
    }
  });
});
describe("key staggering",()=>{
  it.each([
    ["down",[2,5,8,11,14,17]],["up",[17,14,11,8,5,2]],
    ["center",[8,5,2,2,5,8]],["edges",[2,5,8,8,5,2]]
  ] as [StaggerDirection,number[]][])("aligns to the earliest key and arranges %s", (direction,expected)=>{
    const plan=staggerPlan(rows,direction,3,1,false);
    expect(plan.items.map(r=>r.start)).toEqual(expected);
    expect(plan.items.every(r=>r.end-r.start===6)).toBe(true);
  });
  it("aligns unequal blocks by first or last key, including subframes and layer boundaries",()=>{
    const selection=[rows[0],{...rows[1],times:[4,6,11.5],low:1.5,high:20.5}];
    const plan=(mode:"alignIn"|"alignOut",anchor:"playhead"|"extreme"|"layer")=>
      staggerPlan(selection,mode,100,8,true,anchor,12).items.map(i=>[i.start,i.end]);
    expect(plan("alignIn","playhead")).toEqual([[12,18],[12,19.5]]);
    expect(plan("alignOut","playhead")).toEqual([[6,12],[4.5,12]]);
    expect(plan("alignIn","extreme")).toEqual([[2,8],[2,9.5]]);
    expect(plan("alignOut","extreme")).toEqual([[5.5,11.5],[4,11.5]]);
    expect(plan("alignIn","layer")).toEqual([[0,6],[1.5,9]]);
    expect(plan("alignOut","layer")).toEqual([[83,89],[12.5,20]]);
    expect(staggerPlan(selection,"alignOut",3,1,false,"playhead",1).blocked?.error).toBe("keysRange");
    expect(staggerPlan([{...rows[0],after:1},rows[1]],"alignOut",3,1,false).blocked?.error).toBe("keysConflict");
  });
  it("changes the gap without compounding the previous offset",()=>{
    const shifted=rows.map((r,i)=>({...r,times:r.times.map(n=>n+3*i)}));
    expect(staggerPlan(shifted,"down",3,1,true,"playhead",0,rows).changed).toBe(false);
    expect(staggerPlan(shifted,"down",4,1,true,"playhead",0,rows).items.map(i=>i.delta)).toEqual([0,1,2,3,4,5]);
  });
  it("pairs symmetric waves, including odd counts and partial groups",()=>{
    expect(staggerPlan(rows.slice(0,5),"center",3,1,false).items.map(r=>r.start)).toEqual([8,5,2,5,8]);
    expect(staggerPlan(rows.slice(0,5),"up",3,2,false).items.map(r=>r.start)).toEqual([8,8,5,5,2]);
    expect(staggerPlan(rows,"center",3,2,true).items.map(r=>r.delta)).toEqual([3,3,0,0,3,3]);
  });
  it("flags out-of-range keys and unselected neighbours on either side",()=>{
    for(const [change,code] of [[{high:23},"keysRange"],[{after:5},"keysConflict"]] as const)
      expect(staggerPlan([...rows.slice(0,5),{...rows[5],...change}],"down",3,1,false).blocked?.error).toBe(code);
    expect(staggerPlan([rows[0],{...rows[5],before:-7}],"down",3,1,false).blocked?.error).toBe("keysConflict");
    expect(staggerPlan(rows,"down",2,1,false).changed).toBe(false);
  });
});