import {
  ArrowDown, ArrowUp, Asterisk, BracketsCurly, BracketsSquare, CaretDoubleDown,
  CaretDoubleUp, CirclesThree, Clock, ClockClockwise, ClockCounterClockwise,
  Crosshair, Cube, Diamond, EyeSlash, FilmStrip, ImageSquare, Link, LinkBreak,
  Lock, LockKey, LockOpen, MagicWand, MusicNote, Polygon, RadioButton,
  SelectionAll, SelectionBackground, SelectionSlash, Square, Tag, Timer,
  TreeStructure, Wind
} from "@phosphor-icons/react";
import type { SelectionKind } from "../i18n/selection";
import { layerIcons, type LayerCreationIcon } from "./layerCreationIcons";

export const selectionIcons: Record<SelectionKind,LayerCreationIcon> = {
  text:layerIcons["create-text"], solid:layerIcons["create-solid"],
  shape:layerIcons["create-shape"], adjustment:layerIcons["create-adjustment"],
  null:layerIcons["create-null"], camera:layerIcons["create-camera-rig"],
  light:layerIcons["create-light"], precomp:layerIcons["precompose-selected"],
  all:SelectionAll, clear:SelectionSlash, invert:SelectionBackground,
  lockSelected:Lock, locked:LockKey, unlockAll:LockOpen,
  current:Clock, before:ClockCounterClockwise, after:ClockClockwise, work:BracketsSquare,
  image:ImageSquare, video:FilmStrip, audio:MusicNote, source:Link,
  label:Tag, threeD:Cube, twoD:Square, guide:Crosshair, solo:RadioButton, hidden:EyeSlash,
  parent:ArrowUp, children:ArrowDown, ancestors:CaretDoubleUp, descendants:CaretDoubleDown,
  family:TreeStructure, siblings:CirclesThree, root:LinkBreak,
  keys:Diamond, expression:BracketsCurly, effect:MagicWand, mask:Polygon,
  blur:Wind, remap:Timer, collapse:Asterisk
};
