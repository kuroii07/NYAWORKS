import { selectionCopy, selectionLocale } from "../i18n/selection";
import type { LanguageId } from "../i18n/languages";
import type { UiCopy } from "../i18n/types";
import type { ActionError } from "./types";
import { getLayerFailureMessage } from "./layerFeedback";

export function selectionFeedback(id:LanguageId, copy:UiCopy["home"], data:unknown, error?:ActionError) {
  const locale = selectionLocale(id);
  if (error?.code === "no-locked") return selectionCopy.noLocked[locale];
  if (error?.code === "stale-locks") return selectionCopy.staleLocks[locale];
  if (error?.code === "lock-failed") return selectionCopy.lockFailed[locale];
  if (error?.code === "no-match") return selectionCopy.empty[locale];
  if (error?.code === "family-locked") return selectionCopy.locked[locale];
  if (error?.code === "selection-failed") return selectionCopy.failed[locale];
  if (error) return getLayerFailureMessage(error,copy.layerFeedback);
  const count = (data as {count?:number} | undefined)?.count;
  const lock = (data as {lock?:string} | undefined)?.lock;
  const message = lock === "locked" ? "lockedCount" : lock === "selected" ? "selectedCount" : lock === "unlocked" ? "unlockedCount" : "selected";
  return typeof count === "number" ? selectionCopy[message][locale].replace("{n}",String(count)) : selectionCopy.failed[locale];
}
