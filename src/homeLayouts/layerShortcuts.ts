import { ANCHOR_POSITIONS, type AnchorPosition } from "../actions/anchorTypes";
import { ALIGNMENT_ACTIONS, type AlignmentAction } from "../actions/alignmentTypes";
import { ANCHOR_ACTION_DEFINITIONS, getAnchorActionId } from "../actions/definitions/anchorActions";
import { ALIGNMENT_ACTION_DEFINITIONS, getAlignmentActionId } from "../actions/definitions/alignmentActions";
import {compLabels,type CompKey} from "../i18n/compositions";
import {compKeys} from "../actions/definitions/compositions";
import { layerTools } from "../actions/definitions/layerTools";
import { layerToolLabels, type LayerTool } from "../i18n/layerTools";
import { layerPageCopy } from "../i18n/layerPage";
import { selectionCopy, selectionLabels } from "../i18n/selection";
import type { LocalizedActionText } from "../actions/types";

export type LayerShortcutId = Exclude<CompKey,"duplicateComp"> | LayerTool | "layerRename" | "advancedSelection" | "locked" | "lockSelected" | "clear"
  | `anchor.${AnchorPosition}` | `align.${AlignmentAction}`;

export const managementSelections = {
  locked:"locked", lockSelected:"lockSelected", invertSelection:"invert", clear:"clear"
} as const;

export function layerShortcutLabels(locale:keyof LocalizedActionText) {
  const labels = {} as Record<LayerShortcutId,string>;
  for (const key of compKeys) if(key!=="duplicateComp")labels[key]=compLabels[key][locale];
  for (const key of layerTools) labels[key]=layerToolLabels[key][locale];
  labels.layerRename=layerPageCopy.rename[locale];
  labels.advancedSelection=selectionCopy.advanced[locale];
  labels.locked=selectionLabels.locked[locale];
  labels.lockSelected=selectionLabels.lockSelected[locale];
  labels.clear=selectionLabels.clear[locale];
  for (const position of ANCHOR_POSITIONS) {
    const def=ANCHOR_ACTION_DEFINITIONS.find(item=>item.id===getAnchorActionId(position))!;
    labels[`anchor.${position}`]=def.description![locale];
  }
  for (const action of ALIGNMENT_ACTIONS) {
    const def=ALIGNMENT_ACTION_DEFINITIONS.find(item=>item.id===getAlignmentActionId(action))!;
    labels[`align.${action}`]=def.title[locale];
  }
  return labels;
}
