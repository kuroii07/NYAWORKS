import { AlignRight, ArrowElbowRightDown, BezierCurve, SelectionPlus, Clipboard, Rewind, ArrowBendDownLeft, LinkSimpleBreak, ArrowCounterClockwise, Swap, Copy, ClipboardText, LinkSimple, GridNine, CircleDashed, ArrowsOutLineHorizontal, Columns, TextAa, Tag, Shuffle, BookmarkSimple, CopySimple, RadioButton, Eye, ArrowUp, ArrowDown,
  ArrowFatLineLeft, ArrowFatLineRight, ArrowsHorizontal, ArrowLineLeft, ArrowLineRight, BracketsSquare, Timer, Scissors, AlignCenterHorizontal, ArrowsInLineHorizontal,
  ArrowsDownUp, ArrowLineUp, ArrowLineDown, SortAscending, Link, LinkBreak, TreeStructure,
  FileMagnifyingGlass, FolderOpen, ArrowsOutLineVertical, FlipHorizontal, FlipVertical, Steps, Graph } from "@phosphor-icons/react";
import { layerToolId, layerTools } from "../actions/definitions/layerTools";
import type { LayerTool } from "../i18n/layerTools";
import { RENAME_ID } from "../actions/definitions/renameAction";
import { ANCHOR_POSITIONS } from "../actions/anchorTypes";
import { getAnchorActionId } from "../actions/definitions/anchorActions";
import { getAlignmentActionId } from "../actions/definitions/alignmentActions";
import { selectionId, selectionKinds } from "../actions/definitions/selectionActions";
import { getLayerActionId, LAYER_ACTIONS } from "../actions/layerActionTypes";
import { layerIcons, type LayerCreationIcon } from "./layerCreationIcons";
import { selectionIcons } from "./selectionIcons";
import { ALIGNMENT_ACTIONS, AlignGridIcon, AnchorGridIcon } from "./spatialIcons";

// The action registry stays independent of React. Search and the grids share glyphs.
const actionIcons = new Map<string, LayerCreationIcon>();
export const layerToolIcons:Record<LayerTool,LayerCreationIcon> = {
  alignEndKeys:AlignRight, pasteInKeys:ArrowElbowRightDown, spaceKeys:AlignCenterHorizontal, scaleKeys:ArrowsInLineHorizontal,
  cloneKeys:SelectionPlus, curveKeys:BezierCurve, copyKeys:CopySimple, pasteKeys:Clipboard, reverseKeys:Rewind, pasteReversedKeys:ArrowBendDownLeft,
  extendToStart:ArrowFatLineLeft, extendToEnd:ArrowFatLineRight, extendBoth:ArrowsHorizontal,
  trimIn:ArrowLineLeft, trimOut:ArrowLineRight, matchWorkArea:BracketsSquare, setDuration:Timer, splitLayer:Scissors,
  locateLayerSource:FileMagnifyingGlass, openSourceFolder:FolderOpen, moveToLayer:ArrowsOutLineVertical,
  setLabel:Tag, randomLabel:Shuffle, addMarker:BookmarkSimple, duplicateLayer:CopySimple,
  soloLayers:RadioButton, visibility:Eye, moveUp:ArrowUp, moveDown:ArrowDown, reverseOrder:ArrowsDownUp,
  toTop:ArrowLineUp, toBottom:ArrowLineDown, sortLayers:SortAscending, linkParent:Link,
  chainParent:TreeStructure, unlinkParent:LinkBreak, flipX:FlipHorizontal, flipY:FlipVertical, offset:Steps, connectLayers:Graph,
  mirrorLayers:Columns, distributeLayers:ArrowsOutLineHorizontal, gridLayers:GridNine, radialLayers:CircleDashed,
  copyProperties:Copy, pasteProperties:ClipboardText, linkProperties:LinkSimple,
  unlinkProperties:LinkSimpleBreak, resetProperties:ArrowCounterClockwise, swapProperties:Swap
};
for (const key of layerTools) actionIcons.set(layerToolId(key),layerToolIcons[key]);
actionIcons.set(RENAME_ID, TextAa);
for (const action of LAYER_ACTIONS) actionIcons.set(getLayerActionId(action),layerIcons[action]);
for (const kind of selectionKinds) actionIcons.set(selectionId(kind),selectionIcons[kind]);
for (const position of ANCHOR_POSITIONS) {
  actionIcons.set(getAnchorActionId(position),()=> <AnchorGridIcon position={position}/>);
}
for (const entry of ALIGNMENT_ACTIONS) {
  actionIcons.set(getAlignmentActionId(entry.action),()=> <AlignGridIcon action={entry}/>);
}

export function getActionIcon(key:string) {
  return actionIcons.get(key);
}
