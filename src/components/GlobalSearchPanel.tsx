import {compForId} from "../actions/definitions/compositions";
import type {CompKey} from "../i18n/compositions";
import { markerShortcut } from "../actions/layerTools";
import { toolForId } from "../actions/definitions/layerTools";
import type { LayerTool } from "../i18n/layerTools";
import type { ActionResult } from "../actions/types";
import { getActionIcon } from "../icons/actionIcons";
import { isLockSnapshot, type LockSnapshot } from "../actions/layerLocks";
import { selectionFeedback } from "../actions/selectionFeedback";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowClockwise,
  BracketsCurly,
  FileCode,
  MagicWand,
  MagnifyingGlass,
  SlidersHorizontal,
  Wrench
} from "@phosphor-icons/react";
import { useLanguage } from "../i18n/LanguageProvider";
import { HOME_TOOL_CATALOG } from "../homeLayouts/catalog";
import { groupGlobalSearchItems } from "../search/searchOperations";
import { useOptionalGlobalSearch } from "../search/GlobalSearchProvider";
import type { GlobalSearchItem } from "../search/types";
import { useToast } from "../notifications/ToastProvider";
import { getAnchorFailureMessage } from "../actions/anchorFeedback";
import { getAlignmentFailureMessage } from "../actions/alignmentFeedback";
import { isAlignmentActionId } from "../actions/definitions/alignmentActions";
import { getLayerFailureMessage, getLayerSuccessMessage } from "../actions/layerFeedback";
import { coreActionRegistry } from "../actions/registry";

const SEARCH_IDLE_CLOSE_MS = 4000;

function searchFailureMessage(
  reason: string | undefined,
  copy: ReturnType<typeof useLanguage>["copy"]
): string {
  if (reason === "unavailable" || reason === "host-unavailable") {
    return copy.resources.hostActionUnavailable;
  }
  if (reason && Object.prototype.hasOwnProperty.call(copy.resources.commandFailures, reason)) {
    return copy.resources.commandFailures[
      reason as keyof typeof copy.resources.commandFailures
    ];
  }
  if (reason === "unsupported-tool") return copy.home.plannedTitleSuffix;
  return copy.home.layerFeedback.hostError;
}

function SearchItemIcon({ item }: { item: GlobalSearchItem }) {
  const ToolIcon = item.toolId ? HOME_TOOL_CATALOG[item.toolId]?.icon : getActionIcon(item.iconKey);
  if (ToolIcon) return <ToolIcon aria-hidden="true" weight="regular" />;
  if (item.kind === "effect") return <MagicWand aria-hidden="true" weight="regular" />;
  if (item.kind === "preset") return <SlidersHorizontal aria-hidden="true" weight="regular" />;
  if (item.kind === "expression") return <BracketsCurly aria-hidden="true" weight="regular" />;
  if (item.kind === "script") return <FileCode aria-hidden="true" weight="regular" />;
  return <Wrench aria-hidden="true" weight="regular" />;
}

export function GlobalSearchPanel({ onExecute, onLayerTool, onComposition }: {
  onComposition?: (key:CompKey,result:ActionResult) => void;
  onExecute?: (item: GlobalSearchItem, locks?:LockSnapshot) => void;
  onLayerTool?: (key:LayerTool,result:ActionResult) => void;
}) {
  const { copy, languageId } = useLanguage();
  const { toast } = useToast();
  const globalSearch = useOptionalGlobalSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const selectedResultRef = useRef<HTMLButtonElement>(null);
  const executionRef = useRef(false);
  const autoCloseTimerRef = useRef<number | null>(null);
  const searchInteractedRef = useRef(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const home = copy.home;
  const modifierKey =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
      ? "⌘"
      : "Ctrl";
  const results = useMemo(() => globalSearch?.search(query) ?? [], [globalSearch, query]);
  const groups = useMemo(() => groupGlobalSearchItems(results), [results]);

  function clearAutoCloseTimer() {
    if (autoCloseTimerRef.current !== null) {
      window.clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  }

  function closeSearch() {
    clearAutoCloseTimer();
    searchInteractedRef.current = false;
    setOpen(false);
  }

  function markSearchInteraction() {
    searchInteractedRef.current = true;
    clearAutoCloseTimer();
  }

  useEffect(() => {
    function handleGlobalShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        searchInteractedRef.current = Boolean(query.trim());
        setOpen(true);
        inputRef.current?.focus();
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
    document.addEventListener("keydown", handleGlobalShortcut);
    return () => document.removeEventListener("keydown", handleGlobalShortcut);
  }, [query]);

  useEffect(() => {
    clearAutoCloseTimer();
    if (!open || searchInteractedRef.current) return;

    autoCloseTimerRef.current = window.setTimeout(() => {
      autoCloseTimerRef.current = null;
      setOpen(false);
    }, SEARCH_IDLE_CLOSE_MS);

    return clearAutoCloseTimer;
  }, [open]);

  useEffect(() => {
    function handleDocumentMouseDown(event: MouseEvent) {
      if (!shellRef.current?.contains(event.target as Node)) {
        closeSearch();
      }
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeSearch();
      }
    }

    document.addEventListener("mousedown", handleDocumentMouseDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, []);

  useEffect(() => {
    setSelectedIndex((current) => Math.min(current, Math.max(0, results.length - 1)));
  }, [results.length]);

  useEffect(() => {
    const selectedRow = selectedResultRef.current;
    if (selectedRow && typeof selectedRow.scrollIntoView === "function") {
      selectedRow.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex, results]);

  async function execute(item: GlobalSearchItem | undefined, event: {ctrlKey:boolean;metaKey:boolean;shiftKey:boolean;altKey:boolean}) {
    if (!item || executionRef.current) return;
    executionRef.current = true;
    try {
      const result = globalSearch ? await globalSearch.executeItem(item, event.ctrlKey || event.metaKey, markerShortcut(event),event.shiftKey) : { ok: true as const };
      const comp=compForId(item.actionId);
      if(comp && onComposition){
        if(result.ok)closeSearch();
        onComposition(comp,result.ok?{success:true,message:"",data:result.data}:{success:false,message:"",error:{code:result.reason??"failed"}});
        return;
      }
      const layerTool = toolForId(item.actionId);
      if (layerTool && onLayerTool) {
        if (result.ok) closeSearch();
        onLayerTool(layerTool, result.ok ? {success:true,message:"",data:result.data}
          : {success:false,message:"",error:{code:result.reason ?? "host-error",detail:result.detail}});
        return;
      }
      if (item.action === "execute-action" && item.actionId?.startsWith("layer.select.")) {
        if (!result.ok) {
          toast.warning(selectionFeedback(languageId,home,undefined,{code:result.reason, detail:result.detail}));
          return;
        }
        if (isLockSnapshot(result.data)) {
          closeSearch();
          onExecute?.(item,result.data);
          return;
        }
        toast.info(selectionFeedback(languageId,home,result.data), {duration:1500});
      }
      if (
        !result.ok &&
        item.action === "execute-action" &&
        item.actionId?.startsWith("layer.anchor.")
      ) {
        toast.error(getAnchorFailureMessage({
          code: result.reason,
          detail: result.detail
        }, home.anchorFeedback));
        return;
      }
      if (
        !result.ok &&
        item.action === "execute-action" &&
        item.actionId &&
        isAlignmentActionId(item.actionId)
      ) {
        toast.error(getAlignmentFailureMessage({
          code: result.reason,
          detail: result.detail
        }, home.alignmentFeedback));
        return;
      }
      if (!result.ok) {
        if (item.action === "execute-action" && item.actionId &&
            coreActionRegistry.get(item.actionId)?.execute.command === "runLayerAction") {
          toast.error(getLayerFailureMessage({ code: result.reason, detail: result.detail }, home.layerFeedback));
          return;
        }
        toast.error(searchFailureMessage(result.reason, copy));
        return;
      }
      const notice = getLayerSuccessMessage(result.data, home.layerFeedback);
      if (notice) toast.info(notice);
      onExecute?.(item);
      closeSearch();
    } finally {
      window.setTimeout(() => { executionRef.current = false; }, 120);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearch();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      markSearchInteraction();
      setOpen(true);
      setSelectedIndex((current) => Math.min(current + 1, Math.max(0, results.length - 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      markSearchInteraction();
      setSelectedIndex((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      markSearchInteraction();
      void execute(results[selectedIndex],event);
    }
  }

  function syncQuery(value: string) {
    markSearchInteraction();
    setQuery(value);
    setOpen(true);
    setSelectedIndex(0);
  }

  return (
    <div className="global-search-shell" ref={shellRef}>
      <label className="global-search">
        <MagnifyingGlass aria-hidden="true" weight="regular" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={home.searchPlaceholder}
          aria-label={home.searchAria}
          aria-autocomplete="list"
          aria-controls={open ? "global-search-results-list" : undefined}
          aria-expanded={open}
          aria-activedescendant={
            open && results[selectedIndex]
              ? `global-search-result-${results[selectedIndex].id.replace(/[^a-zA-Z0-9_-]/g, "-")}`
              : undefined
          }
          onFocus={() => {
            if (!open) searchInteractedRef.current = Boolean(query.trim());
            setOpen(true);
          }}
          onChange={(event) => syncQuery(event.currentTarget.value)}
          onInput={(event) => syncQuery(event.currentTarget.value)}
          onCompositionEnd={(event) => syncQuery(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
        />
        <span className="search-key search-key--modifier">{modifierKey}</span>
        <span className="search-key">K</span>
      </label>
      {open ? (
        <div className="global-search-results">
          <div
            className={`global-search-status ${
              globalSearch?.effectsStatus === "connected"
                ? "global-search-status--connected"
                : ""
            }`}
            data-search-effects-status={globalSearch?.effectsStatus}
          >
            <span>
              {globalSearch?.effectsStatus === "loading"
                ? home.searchEffectsLoading
                : globalSearch?.effectsStatus === "connected"
                  ? ""
                  : home.searchEffectsUnavailable}
            </span>
            <button
              type="button"
              className="global-search-status__refresh"
              data-search-refresh-effects="true"
              aria-label={home.searchRefreshEffects}
              title={home.searchRefreshEffects}
              disabled={globalSearch?.effectsStatus === "loading"}
              onClick={() => {
                markSearchInteraction();
                void globalSearch?.refreshEffects();
              }}
            >
              <ArrowClockwise aria-hidden="true" weight="regular" />
            </button>
          </div>
          <div
            id="global-search-results-list"
            className="global-search-results__list"
            role="listbox"
            aria-label={home.searchAria}
          >
            {results.length === 0 ? (
              <div className="global-search-empty">{query.trim() ? home.searchNoResults : home.searchEmpty}</div>
            ) : (
              [...groups.entries()].map(([kind, items]) => items.length > 0 ? (
                <section className="global-search-group" data-search-group={kind} key={kind}>
                  <h3>{home.searchKindLabels[kind]}</h3>
                  {items.map((item) => {
                    const index = results.indexOf(item);
                    return (
                      <button
                        id={`global-search-result-${item.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
                        ref={index === selectedIndex ? selectedResultRef : undefined}
                        className="global-search-result-row"
                        data-search-kind={item.kind}
                        data-selected={index === selectedIndex || undefined}
                        key={item.id}
                        type="button"
                        role="option"
                        title={item.actionId==="layer.precomposeSelected"?home.layerActionTooltips.precompose:undefined}
                        aria-selected={index === selectedIndex}
                        onClick={() => {
                          markSearchInteraction();
                          setSelectedIndex(index);
                        }}
                        onDoubleClick={event => void execute(item,event)}
                      >
                        <span className={`global-search-result-row__icon global-search-kind-icon global-search-kind-icon--${item.kind}`}>
                          <SearchItemIcon item={item} />
                        </span>
                        <span>{item.displayName ?? item.name}</span>
                      </button>
                    );
                  })}
                </section>
              ) : null)
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
