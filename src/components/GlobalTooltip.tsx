import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../i18n/LanguageProvider";
import { useSettings } from "../settings/SettingsProvider";
import {
  getTooltipPosition,
  type TooltipPlacement
} from "./tooltipPosition";
import { resolveTooltipTitle } from "./tooltipTitle";

interface TooltipState {
  singleLine: boolean;
  text: string;
  left: number;
  placement: TooltipPlacement;
  top: number;
}

const TOOLTIP_ATTRIBUTE = "data-nyaworks-tooltip";

function findTooltipTarget(value: EventTarget | null): HTMLElement | null {
  return value instanceof Element
    ? value.closest<HTMLElement>(`[title], [${TOOLTIP_ATTRIBUTE}]`)
    : null;
}

export function GlobalTooltip() {
  const { languageId } = useLanguage();
  const { generalSettings } = useSettings();
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const activeTarget = useRef<HTMLElement | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    function clearTimer() {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        timer.current = null;
      }
    }

    function restoreTitle(target: HTMLElement | null) {
      if (!target) {
        return;
      }

      const restoredTitle = resolveTooltipTitle(
        target.getAttribute("title"),
        target.getAttribute(TOOLTIP_ATTRIBUTE)
      );
      if (restoredTitle) {
        target.setAttribute("title", restoredTitle);
      }
      target.removeAttribute(TOOLTIP_ATTRIBUTE);
    }

    function hideTooltip() {
      clearTimer();
      restoreTitle(activeTarget.current);
      activeTarget.current = null;
      setTooltip(null);
    }

    function showForTarget(target: HTMLElement) {
      if (target === activeTarget.current) {
        return;
      }

      hideTooltip();

      const title =
        target.getAttribute("title") ??
        target.getAttribute(TOOLTIP_ATTRIBUTE);
      if (!title) {
        return;
      }

      target.setAttribute(TOOLTIP_ATTRIBUTE, title);
      target.removeAttribute("title");
      activeTarget.current = target;

      if (!generalSettings.tooltipsEnabled) {
        return;
      }

      timer.current = window.setTimeout(() => {
        if (!target.isConnected || target !== activeTarget.current) return;
        const rect = target.getBoundingClientRect();
        const position = getTooltipPosition(
          rect,
          window.innerWidth,
          window.innerHeight,
          target.closest(".sidebar") !== null,
          target.closest(".sidebar") !== null ? 192 : 0
        );
        setTooltip({
          singleLine:
            target.closest(".anchor-button") !== null ||
            target.getAttribute("data-tooltip-single-line") === "true",
          text: title,
          ...position
        });
      }, generalSettings.tooltipDelayMs);
    }

    function handlePointerOver(event: PointerEvent) {
      const target = findTooltipTarget(event.target);
      if (target && !event.buttons) {
        showForTarget(target);
      }
    }

    function handlePointerOut(event: PointerEvent) {
      const target = activeTarget.current;
      if (!target) {
        return;
      }

      const related = event.relatedTarget;
      if (related instanceof Node && target.contains(related)) {
        return;
      }

      hideTooltip();
    }

    function handleFocusIn(event: FocusEvent) {
      const target = findTooltipTarget(event.target);
      if (target) {
        showForTarget(target);
      }
    }

    function handleFocusOut(event: FocusEvent) {
      const target = activeTarget.current;
      const related = event.relatedTarget;
      if (
        target &&
        related instanceof Node &&
        target.contains(related)
      ) {
        return;
      }

      hideTooltip();
    }

    document.addEventListener("pointerover", handlePointerOver);
    document.addEventListener("pointerout", handlePointerOut);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    document.addEventListener("pointerdown", hideTooltip, true);
    document.addEventListener("click", hideTooltip, true);
    document.addEventListener("contextmenu", hideTooltip, true);
    window.addEventListener("scroll", hideTooltip, true);
    window.addEventListener("resize", hideTooltip);

    return () => {
      document.removeEventListener("pointerover", handlePointerOver);
      document.removeEventListener("pointerout", handlePointerOut);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      document.removeEventListener("pointerdown", hideTooltip, true);
      document.removeEventListener("click", hideTooltip, true);
      document.removeEventListener("contextmenu", hideTooltip, true);
      window.removeEventListener("scroll", hideTooltip, true);
      window.removeEventListener("resize", hideTooltip);
      clearTimer();
      restoreTitle(activeTarget.current);
    };
  }, [
    generalSettings.tooltipDelayMs,
    generalSettings.tooltipsEnabled,
    languageId
  ]);

  useLayoutEffect(() => {
    const el = tooltipRef.current;
    const target = activeTarget.current;
    if (!tooltip || !el || !target) return;
    const {width,height} = el.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const popup = target.closest("[data-tooltip-boundary]")?.getBoundingClientRect();
    const anchor = popup ? {left:rect.left, right:rect.right, width:rect.width,
      top:popup.top, bottom:popup.bottom, height:popup.height} : rect;
    const pos = getTooltipPosition(anchor,window.innerWidth,window.innerHeight,
      !!target.closest(".sidebar"),width,height);
    if (Math.abs(pos.left-tooltip.left)>.5 || Math.abs(pos.top-tooltip.top)>.5 || pos.placement!==tooltip.placement) {
      setTooltip({...tooltip,...pos});
    }
  }, [tooltip]);

  // Escape the isolated panel stacking context so popovers also get tooltips.
  return tooltip ? createPortal(
    <div
      className="global-tooltip"
      data-placement={tooltip.placement}
      data-single-line={tooltip.singleLine || undefined}
      ref={tooltipRef}
      role="tooltip"
      style={{ left: tooltip.left, top: tooltip.top }}
    >
      {tooltip.text}
    </div>,document.body
  ) : null;
}
