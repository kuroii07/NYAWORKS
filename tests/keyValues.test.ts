import { describe,expect,it } from "vitest";
import { isValueRow,previewValues,validEdit } from "../src/layers/keyValues";

describe("generic keyframe value editing",()=>{
  it("accepts one to four numeric dimensions and validates the selected property's arity",()=>{
    const rows=[
      {index:1,name:"Camera",frame:4,kind:4,property:"Position",dimensions:3,units:"px",values:[10,20,30]},
      {index:1,name:"Camera",frame:8,kind:4,property:"Position",dimensions:3,units:"px",values:[40,50,60]}
    ];
    expect(rows.every(isValueRow)).toBe(true);
    expect(validEdit([4,0,1,2,3],3)).toBe(true);
    expect(validEdit([4,0,1,2],3)).toBe(false);
  });

  it("previews generic 3D and color values while respecting property bounds",()=>{
    const rows=[
      {index:1,name:"Camera",frame:4,kind:4,property:"Position",dimensions:3,units:"px",values:[10,20,30]},
      {index:2,name:"Shape",frame:9,kind:5,property:"Color",dimensions:4,values:[0.1,0.2,0.3,1],min:0,max:1}
    ];
    const position=previewValues(rows,[4,0,1,2,3]);
    expect(position.items[0].next).toEqual([11,22,33]);
    expect(position.changed).toBe(1);
    expect(previewValues(rows,[5,2,0.5,0.5,0.5,0.5]).invalid).toBe(false);
    expect(previewValues(rows,[5,2,2,2,2,2]).invalid).toBe(true);
  });
});
