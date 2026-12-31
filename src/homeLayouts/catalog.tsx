import type { ComponentType } from "react";
import type { IconProps } from "@phosphor-icons/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowsClockwise,
  ArrowsDownUp,
  ArrowsOut,
  BezierCurve,
  Circle,
  CopySimple,
  Diamond,
  Equalizer,
  RadioButton,
  FileImage,
  FolderSimple,
  FolderSimplePlus,
  Folders,
  Lightbulb,
  Link,
  LinkBreak,
  MagicWand,
  MagnifyingGlass,
  Path,
  Plus,
  ProjectorScreen,
  Rectangle,
  Scissors,
  SelectionAll,
  SelectionBackground,
  SlidersHorizontal,
  Sparkle,
  Stack,
  Star,
  Steps,
  TextAlignLeft,
  TextT,
  Trash,
  Waveform
} from "@phosphor-icons/react";
import type { ToolGroupId, ToolId, UiCopy } from "../i18n/types";
import { ANCHOR_POSITIONS } from "../actions/anchorTypes";
import { ALIGNMENT_ACTIONS } from "../actions/alignmentTypes";
import { getAnchorActionId } from "../actions/definitions/anchorActions";
import { getAlignmentActionId } from "../actions/definitions/alignmentActions";
import { layerTools } from "../actions/definitions/layerTools";
import { RENAME_ID } from "../actions/definitions/renameAction";
import {compKeys} from "../actions/definitions/compositions";
import { compIcons, getActionIcon, layerToolIcons } from "../icons/actionIcons";
import { selectionIcons } from "../icons/selectionIcons";
import type { LayerShortcutId } from "./layerShortcuts";
import type {
  HomeGroupIconId,
  HomeLayout,
  HomeLayoutLabel
} from "./types";
import { HOME_GROUP_SLOT_COUNT } from "./types";
import {
  AdjustmentLayerIcon,
  CameraLayerIcon,
  NullObjectIcon,
  PrecomposeIcon,
  ShapeLayerIcon,
  SolidLayerIcon,
  TextLayerIcon,
  UnprecomposeIcon
} from "../icons/layerCreationIcons";

export type HomeToolIcon = ComponentType<IconProps>;

export interface HomeToolDefinition {
  id: ToolId;
  icon: HomeToolIcon;
}

export const BUILT_IN_CREATIVE_LAYOUT_ID = "built-in:creative-general";

function layerShortcuts() {
  const entries = {} as Record<LayerShortcutId,HomeToolDefinition>;
  function add(id:LayerShortcutId,icon:HomeToolIcon) { entries[id]={id,icon}; }
  for (const key of compKeys) if(key!=="duplicateComp")add(key,compIcons[key]);
  for (const key of layerTools) add(key,layerToolIcons[key]);
  add("layerRename",getActionIcon(RENAME_ID)!);
  add("advancedSelection",SelectionAll);
  for (const key of ["locked","lockSelected","clear"] as const) add(key,selectionIcons[key]);
  for (const p of ANCHOR_POSITIONS) add(`anchor.${p}`,getActionIcon(getAnchorActionId(p))!);
  for (const a of ALIGNMENT_ACTIONS) add(`align.${a}`,getActionIcon(getAlignmentActionId(a))!);
  return entries;
}

export const HOME_TOOL_CATALOG: Readonly<Record<ToolId, HomeToolDefinition>> = {
  ...layerShortcuts(),
  textLayer: { id: "textLayer", icon: TextLayerIcon },
  solidLayer: { id: "solidLayer", icon: SolidLayerIcon },
  shapeLayer: { id: "shapeLayer", icon: ShapeLayerIcon },
  unprecompose: { id: "unprecompose", icon: UnprecomposeIcon },
  adjustmentLayer: { id: "adjustmentLayer", icon: AdjustmentLayerIcon },
  precompose: { id: "precompose", icon: PrecomposeIcon },
  camera: { id: "camera", icon: CameraLayerIcon },
  light: { id: "light", icon: Lightbulb },
  nullObject: { id: "nullObject", icon: NullObjectIcon },
  allLayers: { id: "allLayers", icon: SelectionAll },
  textLayers: { id: "textLayers", icon: TextLayerIcon },
  solidLayers: { id: "solidLayers", icon: SolidLayerIcon },
  shapeLayers: { id: "shapeLayers", icon: ShapeLayerIcon },
  adjustmentLayers: { id: "adjustmentLayers", icon: AdjustmentLayerIcon },
  cameraLayers: { id: "cameraLayers", icon: CameraLayerIcon },
  lightLayers: { id: "lightLayers", icon: Lightbulb },
  nullLayers: { id: "nullLayers", icon: NullObjectIcon },
  invertSelection: { id: "invertSelection", icon: SelectionBackground },
  newProjectFolder: { id: "newProjectFolder", icon: FolderSimplePlus },
  organizeProject: { id: "organizeProject", icon: Folders },
  duplicateComp: { id: "duplicateComp", icon: compIcons.duplicateComp },
  packageLayers: { id: "packageLayers", icon: Stack },
  fitComp: { id: "fitComp", icon: ArrowsOut },
  findFootage: { id: "findFootage", icon: MagnifyingGlass },
  removeUnused: { id: "removeUnused", icon: Trash },
  duplicateLayer: { id: "duplicateLayer", icon: CopySimple },
  linkParent: { id: "linkParent", icon: Link },
  unlinkParent: { id: "unlinkParent", icon: LinkBreak },
  moveUp: { id: "moveUp", icon: ArrowUp },
  moveDown: { id: "moveDown", icon: ArrowDown },
  reverseOrder: { id: "reverseOrder", icon: ArrowsDownUp },
  soloLayers: { id: "soloLayers", icon: RadioButton },
  addKeyframe: { id: "addKeyframe", icon: Diamond },
  graphEditor: { id: "graphEditor", icon: BezierCurve },
  steppedAnimation: { id: "steppedAnimation", icon: Steps },
  loopAnimation: { id: "loopAnimation", icon: ArrowsClockwise },
  sequenceAnimation: { id: "sequenceAnimation", icon: TextAlignLeft },
  timeOffset: { id: "timeOffset", icon: Waveform },
  easingControl: { id: "easingControl", icon: Equalizer },
  newText: { id: "newText", icon: TextT },
  textLayout: { id: "textLayout", icon: TextAlignLeft },
  splitText: { id: "splitText", icon: Scissors },
  rectangle: { id: "rectangle", icon: Rectangle },
  circle: { id: "circle", icon: Circle },
  star: { id: "star", icon: Star },
  path: { id: "path", icon: Path },
  effects: { id: "effects", icon: MagicWand },
  adjust: { id: "adjust", icon: SlidersHorizontal },
  quickPreset: { id: "quickPreset", icon: Sparkle },
  layerStyles: { id: "layerStyles", icon: Stack },
  linkEffects: { id: "linkEffects", icon: Link },
  audioResponse: { id: "audioResponse", icon: Waveform },
  moreTools: { id: "moreTools", icon: Plus }
};

export const HOME_GROUP_ICON_CATALOG: Readonly<
  Record<HomeGroupIconId, HomeToolIcon>
> = {
  folder: FolderSimple,
  layers: Stack,
  curve: BezierCurve,
  text: TextT,
  effects: MagicWand,
  project: ProjectorScreen,
  camera: CameraLayerIcon,
  shape: ShapeLayerIcon,
  media: FileImage,
  sparkle: Sparkle
};

function translatedGroup(
  id: ToolGroupId,
  iconId: HomeGroupIconId,
  toolSlots: ToolId[]
) {
  const normalizedSlots = [
    ...toolSlots.slice(0, HOME_GROUP_SLOT_COUNT),
    ...Array.from(
      { length: Math.max(0, HOME_GROUP_SLOT_COUNT - toolSlots.length) },
      () => null
    )
  ];

  return {
    id,
    name: { kind: "translation", key: id } as const,
    iconId,
    visible: true,
    toolSlots: normalizedSlots
  };
}

export const BUILT_IN_HOME_LAYOUTS: readonly HomeLayout[] = [
  {
    id: BUILT_IN_CREATIVE_LAYOUT_ID,
    kind: "built-in",
    name: { kind: "translation", key: "creativeGeneral" },
    createdAt: "2026-09-24T00:00:00.000Z",
    updatedAt: "2026-09-24T00:00:00.000Z",
    groups: [
      translatedGroup("compositionProject", "folder", [
        "newProjectFolder",
        "organizeProject",
        "duplicateComp",
        "packageLayers",
        "fitComp",
        "findFootage",
        "removeUnused"
      ]),
      translatedGroup("layerActions", "layers", [
        "duplicateLayer",
        "linkParent",
        "unlinkParent",
        "moveUp",
        "moveDown",
        "reverseOrder",
        "soloLayers"
      ]),
      translatedGroup("animationTime", "curve", [
        "addKeyframe",
        "graphEditor",
        "steppedAnimation",
        "loopAnimation",
        "sequenceAnimation",
        "timeOffset",
        "easingControl"
      ]),
      translatedGroup("textShapes", "text", [
        "newText",
        "textLayout",
        "splitText",
        "rectangle",
        "circle",
        "star",
        "path"
      ]),
      translatedGroup("effectsPresets", "effects", [
        "effects",
        "adjust",
        "quickPreset",
        "layerStyles",
        "linkEffects",
        "audioResponse",
        "moreTools"
      ])
    ]
  }
];

export function getHomeLayoutLabel(
  label: HomeLayoutLabel,
  copy: UiCopy
): string {
  if (label.kind === "custom") {
    return label.value;
  }

  return label.key === "creativeGeneral"
    ? copy.settings.home.layoutNames.creativeGeneral
    : copy.home.groupTitles[label.key];
}

export function isKnownHomeToolId(value: unknown): value is ToolId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(HOME_TOOL_CATALOG, value)
  );
}

export function isKnownHomeGroupIconId(
  value: unknown
): value is HomeGroupIconId {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(HOME_GROUP_ICON_CATALOG, value)
  );
}

export { HOME_GROUP_SLOT_COUNT };
