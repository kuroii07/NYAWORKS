import { layerToolHints, layerToolLabels, type LayerTool } from "../../i18n/layerTools";
import type { NyaActionDefinition } from "../types";

export const toolGroups = {
  keyframes:["copyKeys","reverseKeys","cloneKeys","spaceKeys","scaleKeys","alignEndKeys"],
  curves:["curveKeys"],
  keyPaste:["pasteKeys","pasteReversedKeys","pasteInKeys"],
  sources:["locateLayerSource","openSourceFolder"],
  display:["setLabel","randomLabel","addMarker","duplicateLayer","soloLayers","visibility"],
  order:["moveUp","moveDown","reverseOrder","toTop","toBottom","sortLayers","moveToLayer"],
  time:["trimIn","trimOut","matchWorkArea","setDuration","splitLayer","offset","extendToStart","extendToEnd","extendBoth"],
  transform:["linkParent","chainParent","unlinkParent","flipX","flipY","connectLayers","mirrorLayers"],
  arrangement:["distributeLayers","gridLayers","radialLayers"],
  properties:["copyProperties","pasteProperties","linkProperties","unlinkProperties","resetProperties","swapProperties"]
} as const satisfies Record<string,readonly LayerTool[]>;

export const layerTools = Object.keys(layerToolLabels) as LayerTool[];
export function isLayerTool(value:unknown): value is LayerTool {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(layerToolLabels,value);
}
export function isKeyTool(key:LayerTool) {
  return [toolGroups.keyframes,toolGroups.curves,toolGroups.keyPaste].some(group=>group.some(item=>item===key));
}
export function layerToolId(key:LayerTool) { return (isKeyTool(key)?"animation.":"layer.tools.")+key; }
export function toolForId(id?:string) {
  return layerTools.find(key=>layerToolId(key)===id);
}
export const propertyDialogs=["copyProperties","unlinkProperties","resetProperties","swapProperties"] as const;
export type PropertyDialogKey=typeof propertyDialogs[number];
export function isPropertyDialog(key:LayerTool):key is PropertyDialogKey {
  return propertyDialogs.some(k=>key===k);
}
export const dialogTools = ["setLabel","sortLayers","linkParent","chainParent","offset","moveToLayer","setDuration","scaleKeys",...propertyDialogs,...toolGroups.arrangement] as const;
export type DialogTool = typeof dialogTools[number];
export function needsDialog(key:LayerTool):key is DialogTool {
  return dialogTools.some(k=>k===key);
}

export const layerToolDefinitions: NyaActionDefinition[] = layerTools.map(key=>({
  id:layerToolId(key), title:layerToolLabels[key], description:layerToolHints[key], icon:layerToolId(key),
  // Solo can restore a prior isolation even after deselecting everything.
  category:isKeyTool(key)?"animation":"layer", requirements:key==="copyKeys" || key==="curveKeys" ? ["host"] : key==="soloLayers" ? ["host","activeComp"] : ["host","activeComp","selectedLayers"], supportsPie:false,
  execute:{type:"host",command:"runLayerTool",payload:{key}},
  undoPolicy:key==="copyProperties" || toolGroups.sources.some(id=>id===key) ? "none" : "host-undo-group"
}));
