import { describe, expect, it } from "vitest";
import { initialRules, previewNames } from "../src/layers/rename";

const rows = [
  {id:1,index:1,name:"Spark",selected:true,locked:false},
  {id:2,index:2,name:"Glow",selected:false,locked:false},
  {id:3,index:3,name:"Dust",selected:true,locked:false},
  {id:4,index:4,name:"Locked",selected:true,locked:true}
];

describe("layer rename preview", () => {
  it("keeps unselected and locked layers out of the write targets", () => {
    const result = previewNames(rows, {...initialRules, prefix:"FX_", number:true});
    expect(result.preview.map(item => item.next)).toEqual(["FX_Spark01", "FX_Dust02"]);
    expect(result.changed).toBe(2);
    expect(result.invalid).toBe(false);
  });

  it("supports reverse numbering and replacement", () => {
    const result = previewNames(rows, {
      ...initialRules, find:"", replace:"", base:"Particle_", number:true,
      reverse:true, start:"3", step:"2", digits:"2"
    });
    expect(result.preview.map(item => item.next)).toEqual(["Particle_05", "Particle_03"]);
  });

  it("flags duplicate and invalid names before commit", () => {
    const duplicate = previewNames(rows, {...initialRules, base:"Same"});
    expect(duplicate.duplicates).toBe(true);
    const invalid = previewNames(rows, {...initialRules, base:" "});
    expect(invalid.invalid).toBe(true);
  });
});
