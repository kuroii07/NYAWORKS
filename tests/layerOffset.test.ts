import { describe, it, expect } from "vitest";
import { offsetPlan, type OffsetSettings } from "../src/layers/offset";
import { isToolReview } from "../src/actions/layerTools";

const rows=[[10,20],[40,54],[5,12],[22,39],[7,18]].map(([inFrame,outFrame],i)=>({
  inFrame,outFrame,index:2*i+1,name:String(i)
}));
const timing={playhead:13,end:125,display:100};
function plan(options:Partial<OffsetSettings>) {
  const result=offsetPlan(rows,timing,{
    mode:"stagger",anchor:"playhead",stride:1,amount:3,reverse:false,seed:27,...options
  });
  const preview=rows.map((r,i)=>({start:r.inFrame+result.deltas[i],end:r.outFrame+result.deltas[i]}));
  return {...result,preview:options.reverse ? preview.reverse() : preview};
}

describe("Layer offset planning",()=>{
  it("spaces groups from a common first in point instead of adding to existing gaps",()=>{
    expect(plan({stride:2}).preview.map(r=>r.start)).toEqual([10,10,13,13,16]);
    expect(plan({stride:2,mode:"relative"}).preview.map(r=>r.start)).toEqual([10,40,8,25,13]);
  });
  it("uses the last layer as anchor in reverse and submits in original timeline order",()=>{
    const result=plan({reverse:true,amount:-2});
    expect(result.preview.map(r=>r.start)).toEqual([7,5,3,1,-1]);
    expect(result.deltas).toEqual([-11,-39,-2,-17,0]);
  });
  it("aligns in and out points to the playhead, selection extremes and comp boundaries",()=>{
    for (const [anchor,start,end] of [["playhead",13,13],["extreme",5,54],["boundary",0,125],["firstLayer",10,20]] as const) {
      const lead=plan({mode:"alignIn",anchor});
      const tail=plan({mode:"alignOut",anchor});
      expect(lead.preview.every(r=>r.start===start)).toBe(true);
      expect(tail.preview.every(r=>r.end===end)).toBe(true);
      expect(tail.preview.map(r=>r.end-r.start)).toEqual([10,14,7,17,11]);
      expect(tail.playhead).toBe(anchor==="playhead");
    }
  });
  it("uses exclusive end frames and the longest layer of each group for sequencing",()=>{
    expect(plan({mode:"sequence",amount:0}).preview.map(r=>r.start)).toEqual([10,20,34,41,58]);
    expect(plan({mode:"sequence",amount:-2,stride:2}).preview.map(r=>r.start)).toEqual([10,10,22,22,37]);
  });
  it("keeps a stable random preview with one signed offset per group",()=>{
    const a=plan({mode:"random",stride:2});
    expect(a.deltas).toEqual(plan({mode:"random",stride:2}).deltas);
    expect(a.deltas[0]).toBe(a.deltas[1]);
    expect(a.deltas[2]).toBe(a.deltas[3]);
    expect(a.deltas.every(d=>Math.abs(d)<=3)).toBe(true);
  });
  it("retains subframes and rejects malformed snapshots or invalid strides",()=>{
    expect(offsetPlan(rows,{...timing,playhead:9.75},{mode:"alignIn",anchor:"playhead",
      amount:0,stride:1,reverse:false,seed:0}).deltas[0]).toBe(-.25);
    expect(()=>plan({stride:0})).toThrow();
    const review={key:"offset",token:"1-2",compName:"Test",rows,timing};
    expect(isToolReview(review)).toBe(true);
    expect(isToolReview({...review,timing:undefined})).toBe(false);
    expect(isToolReview({...review,rows:[{...rows[0],inFrame:NaN}]})).toBe(false);
  });
});
