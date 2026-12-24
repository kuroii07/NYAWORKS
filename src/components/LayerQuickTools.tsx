import type { CSSProperties } from "react";
import { SelectionGrid, type SelectionTools } from "./SelectionTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { useToast } from "../notifications/ToastProvider";
import type { LayerToolId, SpatialPositionId, UiCopy } from "../i18n/types";
import type { HomeCreateMode, HomeSpaceMode } from "../settings/types";
import { useActionService } from "../actions/ActionServiceProvider";
import { getAnchorFailureMessage } from "../actions/anchorFeedback";
import { getAlignmentFailureMessage } from "../actions/alignmentFeedback";
import { getLayerFailureMessage, getLayerSuccessMessage } from "../actions/layerFeedback";
import { getAnchorActionId } from "../actions/definitions/anchorActions";
import { getAlignmentActionId } from "../actions/definitions/alignmentActions";
import { getLayerActionId } from "../actions/layerActionTypes";
import { layerIcons } from "../icons/layerCreationIcons";
import { AnchorGridIcon, AlignGridIcon, ALIGNMENT_ACTIONS } from "../icons/spatialIcons";
import type { AlignmentAction } from "../actions/alignmentTypes";
import type {
  LayerAction,
  LayerActionModifier
} from "../actions/layerActionTypes";
import type { ActionRunOptions } from "../actions/types";
import { openTextLayerEditor } from "../textLayerEditor/cepLauncher";

export const CREATE_TOOLS: readonly {
  id: LayerToolId;
  action: LayerAction;
  modifiers: readonly LayerActionModifier[];
}[] = [
  { id: "textLayer", action: "create-text", modifiers: ["none", "alt"] },
  { id: "solidLayer", action: "create-solid", modifiers: ["none"] },
  { id: "shapeLayer", action: "create-shape", modifiers: ["none", "alt", "ctrl", "shift"] },
  { id: "adjustmentLayer", action: "create-adjustment", modifiers: ["none"] },
  { id: "nullObject", action: "create-null", modifiers: ["none", "alt", "ctrl", "shift"] },
  { id: "camera", action: "create-camera-rig", modifiers: ["none", "ctrl"] },
  { id: "light", action: "create-light", modifiers: ["none", "alt", "ctrl", "shift"] },
  { id: "precompose", action: "precompose-selected", modifiers: ["none", "alt", "ctrl", "shift"] },
  { id: "unprecompose", action: "unprecompose-selected", modifiers: ["none"] }
] as const;


const SPATIAL_POSITIONS = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right"
] as const;

export function creationModifier(tool:typeof CREATE_TOOLS[number],event:{altKey:boolean;ctrlKey:boolean;shiftKey:boolean}):LayerActionModifier {
  if (Number(event.altKey)+Number(event.ctrlKey)+Number(event.shiftKey)!==1) return "none";
  const modifier=event.shiftKey?"shift":event.ctrlKey?"ctrl":"alt";
  return tool.modifiers.includes(modifier) ? modifier : "none";
}

type SpatialPosition = SpatialPositionId;

export function CreateToolGrid({
  selection,
  copy,
  mode,
  labeled = false,
  onLayerAction
}: {
  copy: UiCopy["home"];
  selection: SelectionTools;
  mode: HomeCreateMode;
  labeled?:boolean;
  onLayerAction: (
    action: LayerAction,
    modifier: LayerActionModifier
  ) => void;
}) {
  const layers = [
    { id: "create", tools: CREATE_TOOLS },
    { id: "select", tools: [] }
  ] as const;

  return (
    <div className={labeled ? "layer-tiles layer-create" : "create-grid"} data-create-motion={mode}>
      {layers.filter(layer => !labeled || layer.id === "create").map((layer) => {
        const active = layer.id === mode;

        return (
          <div
            aria-hidden={!active || undefined}
            className={`create-grid__layer create-grid__layer--${layer.id}`}
            data-active={active || undefined}
            key={layer.id}
          >
            {layer.id === "select" ? <SelectionGrid tools={selection} active={active}/> : layer.tools.map((tool, index) => {
              const style = {
                "--create-motion-index": index
              } as CSSProperties;
              const createTool = tool;
              const CreateIcon = layerIcons[createTool.action];
              return (
                <div className="create-tool-cell" key={createTool.id} style={style}>
                  <button
                    className={labeled ? "layer-tile" : "tool-button"}
                    data-home-tool={createTool.id}
                    type="button"
                    aria-label={copy.toolLabels[createTool.id]}
                    title={copy.layerActionTooltips[createTool.id]}
                    tabIndex={active ? undefined : -1}
                    onClick={event=>onLayerAction(createTool.action,creationModifier(createTool,event))}
                  >
                    <CreateIcon aria-hidden="true" weight="regular" />
                    {labeled && <span>{copy.toolLabels[createTool.id]}</span>}
                  </button>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function SpatialGrid({
  copy,
  mode,
  onAnchorPosition,
  onAlignment
}: {
  copy: UiCopy["home"];
  mode: HomeSpaceMode;
  onAnchorPosition?: (position: SpatialPosition) => void;
  onAlignment?: (
    action: AlignmentAction,
    options?: ActionRunOptions
  ) => void;
}) {
  const layers = ["anchor", "align"] as const;

  return (
    <div
      className={`anchor-grid ${
        mode === "align" ? "anchor-grid--align" : "anchor-grid--anchor"
      }`}
      data-spatial-motion={mode}
      aria-label={mode === "anchor" ? copy.anchorGridAria : copy.alignGridAria}
    >
      {layers.map((layer) => {
        const active = layer === mode;

        return (
          <div
            aria-hidden={!active || undefined}
            className={`spatial-grid__layer spatial-grid__layer--${layer}`}
            data-active={active || undefined}
            key={layer}
          >
            {SPATIAL_POSITIONS.map((position, index) => {
              const alignmentAction = ALIGNMENT_ACTIONS[index];
              const tooltip =
                layer === "anchor"
                  ? copy.spatialPositionLabels[position]
                  : copy.alignPositionLabels[position];

              return (
                <button
                  className="anchor-button"
                  data-position={position}
                  data-home-tool={active ? (layer==="anchor" ? "anchor."+position : "align."+alignmentAction.action) : undefined}
                  data-motion-index={index}
                  key={position}
                  style={
                    {
                      "--spatial-motion-index": index
                    } as CSSProperties
                  }
                  tabIndex={active ? undefined : -1}
                  type="button"
                  aria-label={tooltip}
                  title={tooltip}
                  onClick={
                    layer === "anchor"
                      ? () => onAnchorPosition?.(position)
                      : (event) =>
                          onAlignment?.(
                            alignmentAction.action,
                            event.altKey || event.shiftKey
                              ? { alignmentTarget: "composition" }
                              : undefined
                          )
                  }
                >
                  <span className="spatial-icon" aria-hidden="true">
                    {layer === "anchor" ? (
                      <AnchorGridIcon position={position} />
                    ) : (
                      <AlignGridIcon action={alignmentAction} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function useLayerQuickActions() {
  const {copy:{home}} = useLanguage();
  const {toast} = useToast();
  const actionService = useActionService();
  async function handleAnchorPosition(position: SpatialPosition) {
    const result = await actionService.run(getAnchorActionId(position));
    if (result.success) {
      return;
    }

    toast.error(getAnchorFailureMessage(result.error, home.anchorFeedback));
    console.warn("NYAWORKS anchor action failed", result.error);
  }

  async function handleAlignment(
    action: AlignmentAction,
    options?: ActionRunOptions
  ) {
    const result = await actionService.run(
      getAlignmentActionId(action),
      options
    );
    if (result.success) {
      return;
    }

    toast.error(
      getAlignmentFailureMessage(
        result.error,
        home.alignmentFeedback
      )
    );
    console.warn("NYAWORKS alignment action failed", result.error);
  }

  async function handleLayerAction(
    action: LayerAction,
    modifier: LayerActionModifier
  ) {
    if (action === "create-text" && modifier === "alt") {
      if (!openTextLayerEditor()) {
        toast.error(home.layerFeedback.unavailable);
      }
      return;
    }

    const result = await actionService.run(getLayerActionId(action), {
      layerModifier: modifier
    });
    if (result.success) {
      const notice = getLayerSuccessMessage(result.data, home.layerFeedback);
      if (notice) toast.info(notice);
      return;
    }

    toast.error(getLayerFailureMessage(result.error, home.layerFeedback));
    console.warn("NYAWORKS layer action failed", result.error);
  }

  return {handleAnchorPosition, handleAlignment, handleLayerAction};
}
