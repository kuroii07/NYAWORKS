import { layerPageCopy } from "../../i18n/layerPage";
import type { NyaActionDefinition } from "../types";

export const RENAME_ID = "layer.rename.batch";
export const renameAction: NyaActionDefinition = {
  id: RENAME_ID, title: layerPageCopy.rename, description: layerPageCopy.subtitle,
  icon: RENAME_ID, category: "layer", requirements: ["host", "activeComp"],
  supportsPie: false, execute: {type: "host", command: "runLayerRename"},
  undoPolicy: "host-undo-group"
};
