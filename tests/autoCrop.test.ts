import {executeComposition} from "../src/actions/compositions";
import {it,expect} from "vitest";
import {alphaBounds,padded,union} from "../src/autoCrop/model";
it("includes one alpha unit and ignores hidden RGB",()=>{
  const p=new Uint8ClampedArray(8*6*4);p[0]=255;
  expect(alphaBounds(p,8,6)).toBeNull();
  p[(1*8+7)*4+3]=1;p[(5*8+3)*4+3]=255;
  expect(alphaBounds(p,8,6)).toEqual({x:3,y:1,width:5,height:5});
  expect(()=>alphaBounds(p,9,6)).toThrow();
});
it("keeps mid-animation extremes and independent padding",()=>{
  const a={x:60,y:70,width:80,height:60},b={...a,x:380};
  expect(padded(union(union(union(null,a),b),a)!,[3,4,5,6])).toEqual({x:54,y:67,width:410,height:68});
  expect(padded({...a,width:1,height:1},[0,0,0,0])).toEqual({...a,width:4,height:4});
});
it("returns an inline crop request without requiring the old CEP child extension", async()=>{
  expect(await executeComposition("autoCrop")).toMatchObject({success:true,data:{kind:"openCrop"}});
});
