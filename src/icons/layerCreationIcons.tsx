import type { ComponentType } from "react";
import { Lightbulb, type IconProps } from "@phosphor-icons/react";
import {
  Adjustment,
  Anchor,
  Camera,
  GraphicDesign,
  RectangleOne,
  Text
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
// An enclosed stack with a film rail, and an open film gate with two separated layers.
export const PrecomposeIcon:LayerCreationIcon = ({size=24,color="currentColor",className=""}) =>
  <span className={("nw-layer-icon "+className).trim()} aria-hidden="true">
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round">
      <path d="M5 4h15a2 2 0 0 1 2 2v11" />
      <rect x="1.8" y="7.1" width="17.2" height="13" rx="1.25"/>
      <path d="M6.1 7.5v12M2 11.4h4M2 15.8h4"/>
      <path d="m7 18 4.5-5 2.3 2.4 1.7-1.6 2.8 4.2Z" fill={color} stroke="none"/>
      <circle cx="15.4" cy="10.9" r="1.35" fill={color} stroke="none"/>
    </svg>
  </span>;

export const UnprecomposeIcon:LayerCreationIcon = ({size=24,color="currentColor",className=""}) =>
  <span className={("nw-layer-icon "+className).trim()} aria-hidden="true">
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7.2 16.3H3a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v2.3M6 3.6V16M2 7.6h4M2 12h4"/>
      <path d="m9 12 6.5-3.1L22 12l-6.5 3.1Z" fill={color} fillOpacity=".22"/>
      <path d="m9 16 6.5 3 6.5-3M9 19.5l6.5 3 6.5-3"/>
    </svg>
  </span>;

export const layerIcons:Record<LayerAction,LayerCreationIcon> = {
  "create-text":TextLayerIcon, "create-solid":SolidLayerIcon, "create-shape":ShapeLayerIcon,
  "create-adjustment":AdjustmentLayerIcon, "create-null":NullObjectIcon,
  "create-camera-rig":CameraLayerIcon, "create-light":Lightbulb,
  "precompose-selected":PrecomposeIcon, "unprecompose-selected":UnprecomposeIcon
};
