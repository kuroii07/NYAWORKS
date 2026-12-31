import {compId,compKeys} from "../actions/definitions/compositions";
import type { CompKey } from "../i18n/compositions";
import {Faders,TreeView,SelectionAll,DiamondsFour,FileArrowUp,FilmStrip,Resize,Crop,ArrowUUpLeft,SignIn,Clock,FrameCorners} from "@phosphor-icons/react";
import { Broom, Eraser, MagicWand, Polygon, ArrowUDownLeft, Books, Bug, Wrench, Diamond, Target, CodeBlock, ToggleRight, Trash, ArrowUpRight, TextT, NumberCircleNine, Gradient, Lightning, Basketball, ArrowClockwise, Metronome, Queue, Waveform, WaveSine, Repeat, MathOperations, ChartBarHorizontal, ArrowElbowRightDown, ArrowElbowLeftUp, Path, BezierCurve, SelectionPlus, Clipboard, Rewind, ArrowBendDownLeft, LinkSimpleBreak, ArrowCounterClockwise, Swap, Copy, ClipboardText, LinkSimple, GridNine, CircleDashed, ArrowsOutLineHorizontal, Columns, TextAa, Tag, Shuffle, BookmarkSimple, CopySimple, RadioButton, Eye, ArrowUp, ArrowDown,
  ArrowFatLineLeft, ArrowFatLineRight, ArrowsHorizontal, ArrowLineLeft, ArrowLineRight, BracketsSquare, Timer, Scissors, AlignCenterHorizontal,
  ArrowsDownUp, ArrowLineUp, ArrowLineDown, SortAscending, Link, LinkBreak, TreeStructure,
  SplitHorizontal, FileMagnifyingGlass, FolderOpen, ArrowsOutLineVertical, FlipHorizontal, FlipVertical, Steps, Graph } from "@phosphor-icons/react";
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
export const compIcons:Record<CompKey,LayerCreationIcon>={
  compOptions:Faders,compGuides:GridNine,compExport:FileArrowUp,compFps:FilmStrip,autoCrop:Crop,compSize:Resize,duplicateComp:CopySimple,workFromLayers:BracketsSquare,resetWorkArea:ArrowCounterClockwise,compDuration:Clock,
  trimWorkArea:Scissors,endToLayers:ArrowLineRight,compUsage:TreeView,sameSourceLayers:SelectionAll,workFromKeys:DiamondsFour,childComp:SignIn,parentComp:ArrowUUpLeft,locateComp:FrameCorners
};
for(const key of compKeys)actionIcons.set(compId(key),compIcons[key]);
export const layerToolIcons:Record<LayerTool,LayerCreationIcon> = {
  removeEffects:MagicWand, removeKeys:Eraser, removeMasks:Polygon, removeMarkers:BookmarkSimple, resetTransforms:ArrowUDownLeft, batchCleanup:Broom,
  expressionLibrary:Books, locateExpressions:Bug, repairExpressions:Wrench, bakeExpressions:Diamond, isolatePaths:Target,
  transferExpressions:CodeBlock, switchExpressions:ToggleRight, removeExpressions:Trash,
  arrowMotion:ArrowUpRight, typeMotion:TextT, numberMotion:NumberCircleNine, fadeMotion:Gradient, blinkMotion:Lightning,
  wiggle:Waveform, overshoot:WaveSine, loopMotion:Repeat, separateDimensions:SplitHorizontal, elasticScale:ArrowElbowRightDown, universalLoop:Repeat, stepMotion:Steps, markerTrigger:Timer,
  bounceMotion:Basketball, spinMotion:ArrowClockwise, swingMotion:Metronome, followMotion:Queue,
  pasteInKeys:ArrowElbowRightDown, pasteOutKeys:ArrowElbowLeftUp, pasteRelativeKeys:Path, spaceKeys:AlignCenterHorizontal, staggerKeys:ChartBarHorizontal, valueKeys:MathOperations,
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
