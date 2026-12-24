import { selectionCopy, selectionLabels, selectionGroups, type SelectionKind } from "../../i18n/selection";
import type { LocalizedActionText, NyaActionDefinition } from "../types";

export const selectionModes = ["replace","add","remove","filter"] as const;
export type SelectionMode = typeof selectionModes[number];
export const defaultGrid: readonly SelectionKind[] = selectionGroups.types;
export const defaultShortcuts: readonly SelectionKind[] = ["invert","label","source","family","current"];
export const selectionKinds = Object.keys(selectionLabels) as SelectionKind[];
export function isSelectionKind(key: unknown): key is SelectionKind {
  return typeof key === "string" && Object.prototype.hasOwnProperty.call(selectionLabels, key);
}
export function isLockCommand(key: SelectionKind) {
  return selectionGroups.locks.some(k => k === key);
}
export function directSelection(key: SelectionKind) {
  return isLockCommand(key) || key === "invert" || key === "clear";
}
export function needsSeed(key: SelectionKind) {
  return key === "lockSelected" || key === "source" || key === "label" ||
    (key !== "root" && selectionGroups.relation.some(k => k === key));
}
export function readSlots(value:unknown, defaults:readonly SelectionKind[]) {
  return Array.isArray(value) && value.length === defaults.length &&
    Array.from(value).every(isSelectionKind) && new Set(value).size === value.length &&
    (defaults !== defaultGrid || !value.includes("all")) ? value as SelectionKind[] : [...defaults];
}
export function assignSlot(slots:readonly SelectionKind[], index:number, kind:SelectionKind) {
  const result = [...slots];
  const other = slots.indexOf(kind);
  if (other !== -1) result[other] = slots[index];
  result[index] = kind;
  return result;
}
export function selectionId(key:SelectionKind) {
  return "layer.select." + key;
}
export const SELECTION_ACTION_DEFINITIONS: readonly NyaActionDefinition[] = selectionKinds.map(key => {
  const title = {...selectionLabels[key]};
  if (!isLockCommand(key) && !selectionGroups.quick.some(k => k === key)) {
    for (const lang of Object.keys(title) as (keyof LocalizedActionText)[]) {
      title[lang] = selectionCopy.select[lang] + title[lang];
    }
  }
  return {
    id: selectionId(key), title, icon: selectionId(key), category: "layer",
    requirements: needsSeed(key) ? ["host","activeComp","selectedLayers"] : ["host","activeComp"],
    supportsPie: false, execute: { type: "host", command: isLockCommand(key) ? "runLayerLocks" : "runLayerSelection", payload: {kind:key} },
    undoPolicy: isLockCommand(key) ? "host-undo-group" : "none"
  };
});
