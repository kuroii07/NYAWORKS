import {compKeys} from "../src/actions/definitions/compositions";
import { layerTools } from "../src/actions/definitions/layerTools";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { coreActionRegistry } from "../src/actions/registry";
import { buildActionSearchItems } from "../src/search/actionSearchAdapter";
import { getActionIcon } from "../src/icons/actionIcons";
import { selectionIcons } from "../src/icons/selectionIcons";
import { layerIcons } from "../src/icons/layerCreationIcons";
import { HOME_TOOL_CATALOG } from "../src/homeLayouts/catalog";
import { selectionKinds } from "../src/actions/definitions/selectionActions";

describe("NYAWORKS icon consistency",()=>{
  it("provides a matching SVG in search for every visible action, including spatial directions",()=>{
    const entries=buildActionSearchItems(coreActionRegistry,"zhCN");
    expect(entries.length).toBe(28+selectionKinds.length+layerTools.length+compKeys.length);
    for (const entry of entries) {
      const Icon=getActionIcon(entry.iconKey);
      expect(Icon,entry.actionId).toBeDefined();
      if (!Icon) continue;
      const html=renderToStaticMarkup(<Icon aria-hidden="true"/>);
      expect(html).toContain("<svg");
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain("viewBox");
    }
    expect(getActionIcon("unknown")).toBeUndefined();
  });
  it("uses two distinct silhouettes in Home and composition actions",()=>{
    const Pack=layerIcons["precompose-selected"], Unpack=layerIcons["unprecompose-selected"];
    expect(renderToStaticMarkup(<Pack size={18}/>)).not.toEqual(renderToStaticMarkup(<Unpack size={18}/>));
    expect(HOME_TOOL_CATALOG.precompose.icon).toBe(Pack);
    expect(HOME_TOOL_CATALOG.unprecompose.icon).toBe(Unpack);
    for(const key of compKeys)expect(HOME_TOOL_CATALOG[key].icon).toBe(getActionIcon("composition."+key));
  });
  it("keeps selection conditions distinguishable even without captions",()=>{
    const glyphs=Object.values(selectionIcons).map(Icon=>renderToStaticMarkup(<Icon/>));
    expect(new Set(glyphs).size).toBe(selectionKinds.length);
  });
  it("shares layer glyphs across creation, selection, tool slots and search",()=>{
    for (const [action,kind,slot] of [
      ["create-text","text","textLayer"], ["create-solid","solid","solidLayer"],
      ["create-shape","shape","shapeLayer"], ["create-camera-rig","camera","camera"],
      ["create-adjustment","adjustment","adjustmentLayer"], ["create-null","null","nullObject"],
      ["create-light","light","light"], ["precompose-selected","precomp","precompose"]
    ] as const) {
      expect(layerIcons[action]).toBe(selectionIcons[kind]);
      expect(HOME_TOOL_CATALOG[slot].icon).toBe(layerIcons[action]);
      expect(getActionIcon("layer.select."+kind)).toBe(layerIcons[action]);
    }
  });
});
