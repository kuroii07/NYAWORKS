import { describe, expect, it } from "vitest";
import { getTooltipPosition } from "../src/components/tooltipPosition";

const targetRect = {
  bottom: 360,
  height: 52,
  left: 6,
  right: 58,
  top: 308,
  width: 52
};

describe("tooltip positioning", () => {
  it("flips a measured multi-line tooltip above the offset icons near the bottom",()=>{
    expect(getTooltipPosition(targetRect,240,383,false,140,65)).toEqual({
      placement:"top",left:78,top:235
    });
  });

  it("keeps narrow right-edge tooltips inside the panel",()=>{
    expect(getTooltipPosition({...targetRect,left:184,right:236},240,500,false,168,48))
      .toEqual({placement:"bottom",left:148,top:368});
  });

  it("places sidebar tooltips beside the icon instead of beneath its button", () => {
    expect(getTooltipPosition(targetRect, 1200, 800, true)).toEqual({
      placement: "right",
      left: 66,
      top: 334
    });
  });

  it("keeps general tooltips centered beneath their target", () => {
    expect(getTooltipPosition(targetRect, 1200, 800, false)).toEqual({
      placement: "bottom",
      left: 104,
      top: 368
    });
  });

  it("can start a general tooltip at the target center before measuring its real width", () => {
    expect(getTooltipPosition(targetRect, 496, 800, false, 0)).toEqual({
      placement: "bottom",
      left: 32,
      top: 368
    });
  });
});
