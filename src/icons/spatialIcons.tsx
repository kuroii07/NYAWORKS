import type { SpatialPositionId as SpatialPosition } from "../i18n/types";
import type { AlignmentAction } from "../actions/alignmentTypes";

const SPATIAL_ICON_COORDINATES: Record<
  SpatialPosition,
  { pointX: number; pointY: number }
> = {
  "top-left": { pointX: 5, pointY: 5 },
  top: { pointX: 13.5, pointY: 5 },
  "top-right": { pointX: 22, pointY: 5 },
  left: { pointX: 5, pointY: 13.5 },
  center: { pointX: 13.5, pointY: 13.5 },
  right: { pointX: 22, pointY: 13.5 },
  "bottom-left": { pointX: 5, pointY: 22 },
  bottom: { pointX: 13.5, pointY: 22 },
  "bottom-right": { pointX: 22, pointY: 22 }
};

export function AnchorModeIcon() {
  return (
    <svg className="spatial-mode-icon" viewBox="0 0 32 32" aria-hidden="true">
      <rect className="spatial-svg__frame" x="8" y="8" width="16" height="16" rx="1.5" />
      <path className="spatial-svg__guide" d="M16 4v4M16 24v4M4 16h4M24 16h4" />
      <rect className="spatial-svg__marker" x="13.5" y="13.5" width="5" height="5" rx="0.8" />
    </svg>
  );
}

export function AlignModeIcon() {
  return (
    <svg className="spatial-mode-icon" viewBox="0 0 32 32" aria-hidden="true">
      <path className="spatial-svg__guide" d="M16 4v24" />
      <rect className="spatial-svg__object" x="10" y="7" width="12" height="5" rx="1" />
      <rect className="spatial-svg__object" x="10" y="20" width="12" height="5" rx="1" />
    </svg>
  );
}

export function AnchorGridIcon({ position }: { position: SpatialPosition }) {
  const { pointX, pointY } = SPATIAL_ICON_COORDINATES[position];

  return (
    <svg className="anchor-grid-icon" viewBox="0 0 32 32" aria-hidden="true">
      <rect className="spatial-svg__frame" x="10" y="10" width="12" height="12" rx="1.5" />
      <rect className="spatial-svg__marker" x={pointX} y={pointY} width="5" height="5" rx="0.8" />
    </svg>
  );
}

type LayerAlignDirection = "left" | "center-x" | "right" | "top" | "center-y" | "bottom";
type ParagraphAlignDirection = "left" | "center" | "right";

export const ALIGNMENT_ACTIONS: readonly {
  position: SpatialPosition;
  kind: "layer" | "paragraph";
  direction: LayerAlignDirection | ParagraphAlignDirection;
  action: AlignmentAction;
}[] = [
  { position: "top-left", kind: "layer", direction: "left", action: "left" },
  { position: "top", kind: "layer", direction: "center-x", action: "center-x" },
  { position: "top-right", kind: "layer", direction: "right", action: "right" },
  { position: "left", kind: "layer", direction: "top", action: "top" },
  { position: "center", kind: "layer", direction: "center-y", action: "center-y" },
  { position: "right", kind: "layer", direction: "bottom", action: "bottom" },
  { position: "bottom-left", kind: "paragraph", direction: "left", action: "paragraph-left" },
  { position: "bottom", kind: "paragraph", direction: "center", action: "paragraph-center" },
  { position: "bottom-right", kind: "paragraph", direction: "right", action: "paragraph-right" }
] as const;

function LayerAlignIcon({ direction }: { direction: LayerAlignDirection }) {
  const guide = {
    left: "M7 5v22",
    "center-x": "M16 5v22",
    right: "M25 5v22",
    top: "M5 7h22",
    "center-y": "M5 16h22",
    bottom: "M5 25h22"
  }[direction];
  const object = {
    left: { x: 8, y: 11, width: 13, height: 10 },
    "center-x": { x: 9.5, y: 11, width: 13, height: 10 },
    right: { x: 11, y: 11, width: 13, height: 10 },
    top: { x: 11, y: 8, width: 10, height: 13 },
    "center-y": { x: 11, y: 9.5, width: 10, height: 13 },
    bottom: { x: 11, y: 11, width: 10, height: 13 }
  }[direction];

  return (
    <svg className="align-grid-icon align-grid-icon--layer" viewBox="0 0 32 32" aria-hidden="true">
      <path className="spatial-svg__guide" d={guide} />
      <rect
        className="spatial-svg__align-object"
        x={object.x}
        y={object.y}
        width={object.width}
        height={object.height}
        rx="1.3"
      />
    </svg>
  );
}

function ParagraphAlignIcon({ direction }: { direction: ParagraphAlignDirection }) {
  const lines = {
    left: [
      [7, 23],
      [7, 19],
      [7, 26],
      [7, 16]
    ],
    center: [
      [9, 23],
      [11, 21],
      [7, 25],
      [10, 22]
    ],
    right: [
      [9, 25],
      [13, 25],
      [7, 25],
      [15, 25]
    ]
  }[direction];

  return (
    <svg className="align-grid-icon align-grid-icon--paragraph" viewBox="0 0 32 32" aria-hidden="true">
      {lines.map(([x1, x2], index) => (
        <path
          className="spatial-svg__paragraph-line"
          d={`M${x1} ${8 + index * 5.25}H${x2}`}
          key={`${x1}-${x2}`}
        />
      ))}
    </svg>
  );
}

export function AlignGridIcon({ action }: { action: (typeof ALIGNMENT_ACTIONS)[number] }) {
  return action.kind === "layer" ? (
    <LayerAlignIcon direction={action.direction as LayerAlignDirection} />
  ) : (
    <ParagraphAlignIcon direction={action.direction as ParagraphAlignDirection} />
  );
}
