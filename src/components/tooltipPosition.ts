export type TooltipPlacement = "bottom" | "top" | "right";

export interface TooltipTargetRect {
  bottom: number;
  height: number;
  left: number;
  right: number;
  top: number;
  width: number;
}

export interface TooltipPosition {
  left: number;
  placement: TooltipPlacement;
  top: number;
}

export function getTooltipPosition(
  rect: TooltipTargetRect,
  viewportWidth: number,
  viewportHeight: number,
  isSidebarItem: boolean,
  tooltipWidth = 192,
  tooltipHeight = 36
): TooltipPosition {
  const gap = 8;
  const width = Math.min(tooltipWidth, Math.max(0,viewportWidth-2*gap));
  const height = Math.min(tooltipHeight, Math.max(0,viewportHeight-2*gap));
  if (isSidebarItem && rect.right + gap + width <= viewportWidth-gap) {
    return {
      placement: "right",
      left: Math.min(viewportWidth - 8, rect.right + 8),
      top: Math.min(
        viewportHeight - gap - height/2,
        Math.max(gap + height/2, rect.top + rect.height / 2)
      )
    };
  }

  const halfWidth = width / 2;
  const below = viewportHeight - rect.bottom;
  const above = below < height + 2*gap && rect.top > below;

  return {
    placement: above ? "top" : "bottom",
    left: Math.min(
      viewportWidth - halfWidth - 8,
      Math.max(halfWidth + 8, rect.left + rect.width / 2)
    ),
    top: Math.max(gap, Math.min(viewportHeight-height-gap, above ? rect.top-height-gap : rect.bottom+gap))
  };
}
