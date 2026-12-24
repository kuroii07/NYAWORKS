import type { ComponentType } from "react";
import { Lightbulb, type IconProps } from "@phosphor-icons/react";
import {
  Adjustment,
  Anchor,
  Camera,
  GraphicDesign,
  Group,
  RectangleOne,
  Text,
  Ungroup
} from "@icon-park/react";
import type { LayerAction } from "../actions/layerActionTypes";

export type LayerCreationIcon = ComponentType<IconProps>;

// Match Phosphor Regular (16 / 256) on IconPark's 48-unit canvas.
function outline(Icon:typeof Anchor, solid=false):LayerCreationIcon {
  return function LayerGlyph({size=24,color="currentColor",className="", "aria-hidden":hidden=true}) {
    return <Icon aria-hidden={hidden} className={("nw-layer-icon " + className).trim()}
      fill={color} size={size} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
      theme={solid ? "filled" : "outline"}/>;
  };
}

export const TextLayerIcon = outline(Text);
export const SolidLayerIcon = outline(RectangleOne, true);
export const ShapeLayerIcon = outline(GraphicDesign);
export const AdjustmentLayerIcon = outline(Adjustment);
export const NullObjectIcon = outline(Anchor);
export const CameraLayerIcon = outline(Camera);
export const PrecomposeIcon = outline(Group);
export const UnprecomposeIcon = outline(Ungroup);

export const layerIcons:Record<LayerAction,LayerCreationIcon> = {
  "create-text":TextLayerIcon, "create-solid":SolidLayerIcon, "create-shape":ShapeLayerIcon,
  "create-adjustment":AdjustmentLayerIcon, "create-null":NullObjectIcon,
  "create-camera-rig":CameraLayerIcon, "create-light":Lightbulb,
  "precompose-selected":PrecomposeIcon, "unprecompose-selected":UnprecomposeIcon
};
