import { isLockSnapshot, type LockSnapshot } from "../actions/layerLocks";
import type { ActionRunOptions } from "../actions/types";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  ArrowClockwise, CaretDown, Check, Funnel, GridNine, MagnifyingGlass, Minus,
  PencilSimple, Plus, SelectionAll, X
} from "@phosphor-icons/react";
import { selectionIcons as icons } from "../icons/selectionIcons";
import { CompactActionMenu } from "./CompactActionMenu";
import { useLanguage } from "../i18n/LanguageProvider";
import { selectionLabels, selectionCopy, selectionGroups, selectionLocale, type SelectionKind } from "../i18n/selection";
import { useToast } from "../notifications/ToastProvider";
import { useSettings } from "../settings/SettingsProvider";
import { useActionService } from "../actions/ActionServiceProvider";
import { selectionFeedback } from "../actions/selectionFeedback";
import { assignSlot, defaultGrid, defaultShortcuts, directSelection, needsSeed, selectionId,
  selectionModes, type SelectionMode } from "../actions/definitions/selectionActions";

const modes = {replace:SelectionAll,add:Plus,remove:Minus,filter:Funnel};
const shortcuts = {replace:"",add:"Shift",remove:"Alt",filter:"Ctrl"};
type View = "advanced" | "grid" | "shortcuts";
type Keys = Pick<MouseEvent,"shiftKey"|"ctrlKey"|"metaKey"|"altKey">;
function modifier(event:Keys): SelectionMode | "multi" {
  const control = event.ctrlKey || event.metaKey;
  if (+event.shiftKey + +control + +event.altKey > 1) return "multi";
  return event.shiftKey ? "add" : event.altKey ? "remove" : control ? "filter" : "replace";
}

export function useSelectionTools(onChanged?:()=>void) {
  const {copy,languageId} = useLanguage();
  const locale = selectionLocale(languageId);
  const {homeSettings,updateHomeSettings} = useSettings();
  const {toast} = useToast();
  const service = useActionService();
  const [view,setView] = useState<View|null>(null);
  const [lockList,setLockList] = useState<LockSnapshot|null>(null);
  function showLocks(list:LockSnapshot) {
    setView(null);
    setLockList(list);
  }
  const [slot,setSlot] = useState(0);
  const [pending,setPending] = useState(false);
  const active = useRef(false);
  const grid = homeSettings.selectionGrid ?? defaultGrid;
  const pins = homeSettings.selectionShortcuts ?? defaultShortcuts;
  const t = (key:keyof typeof selectionCopy) => selectionCopy[key][locale];
  const label = (key:SelectionKind) => selectionLabels[key][locale];
  function open(next:View,index=0) {
    setSlot(index);
    setView(next);
  }
  function save(target:View,slots:SelectionKind[]) {
    updateHomeSettings(target === "grid" ? {selectionGrid:slots} :
      {selectionShortcuts:slots,selectionBanner:true});
    setView(null);
  }
  async function run(key:SelectionKind,mode:SelectionMode="replace",unlock?:ActionRunOptions["unlock"]) {
    if (active.current) return;
    active.current=true;
    setPending(true);
    try {
      const result = await service.run(selectionId(key),{selectionMode:directSelection(key) ? "replace" : mode,...(unlock ? {unlock} : {})});
      if (result.success && isLockSnapshot(result.data)) return showLocks(result.data);
      if (result.success || result.error?.code==="no-locked") setLockList(null);
      const message = selectionFeedback(languageId,copy.home,result.data,result.error);
      if (result.success) {
        onChanged?.();
        toast.info(message,{duration:1500});
        setView(null);
      } else toast.warning(message);
    } catch {
      toast.error(t("failed"));
    } finally {
      active.current=false;
      setPending(false);
    }
  }
  function click(key:SelectionKind, event:Keys) {
    const mode=modifier(event);
    if (mode==="multi") return toast.info(t("multi"));
    if (key==="all") return run(({replace:"all",add:"current",remove:"invert",filter:"clear"} as const)[mode]);
    return run(key,mode);
  }
  function hint(key:SelectionKind) {
    const extra=key==="all" ? [label("current"),label("invert"),label("clear")] :
      directSelection(key) ? [] : [t("add"),t("remove"),t("filter")];
    return [label(key),...extra.map((v,i)=>["Shift","Alt","Ctrl"][i]+"  "+v),
      t("right")+"  "+(key==="all"?t("advanced"):t("details"))].join("\n");
  }
  return {t,label,grid,pins,lockList,showLocks,closeLocks:()=>setLockList(null),open,slot,view,run,click,hint,save,pending,close:()=>setView(null)};
}
export type SelectionTools = ReturnType<typeof useSelectionTools>;

export function SelectionGrid({tools,active}:{tools:SelectionTools;active:boolean}) {
  const {t,label,grid,open,click,run,pending,hint}=tools;
  const [menu,setMenu] = useState<number|null>(null);
  const [keyMode,setKeyMode] = useState<ReturnType<typeof modifier>>("replace");
  useEffect(()=>{
    if (!active) {setMenu(null);setKeyMode("replace");return;}
    const update=(e:KeyboardEvent)=>setKeyMode(modifier(e));
    const reset=()=>setKeyMode("replace");
    window.addEventListener("keydown",update);
    window.addEventListener("keyup",update);
    window.addEventListener("blur",reset);
    return ()=>{window.removeEventListener("keydown",update);window.removeEventListener("keyup",update);window.removeEventListener("blur",reset);};
  },[active]);
  return <>{[...grid,"all" as const].map((kind,index)=>{
    const last=index===8;
    const displayed=last && keyMode!=="multi" ? ({replace:"all",add:"current",remove:"invert",filter:"clear"} as const)[keyMode] : kind;
    const Icon=icons[displayed];
    const Badge=keyMode==="multi" ? null : modes[keyMode];
    const links:SelectionKind[]=selectionGroups.locks.some(k=>k===kind)?[...selectionGroups.locks]:
      kind==="null"?["parent","children","family"]:
      kind==="text"?["keys","expression","label"]:
      kind==="shape"?["keys","effect","mask"]:
      kind==="camera" || kind==="light"?["parent","keys","label"]:
      kind==="precomp"?["source","remap","collapse"]:["label","source","family"];
    return <div className="create-tool-cell selection-cell" key={index}
      style={{"--create-motion-index":index} as CSSProperties}
      onContextMenu={event=>{event.preventDefault();if (!active) return;last?open("advanced"):setMenu(index);}}>
      <button type="button" className="tool-button" aria-label={label(displayed)}
        data-selection={kind} disabled={pending} tabIndex={active?0:-1}
        title={hint(kind)} onClick={event=>{if(active) click(kind,event);}}>
        <Icon aria-hidden="true" weight="regular"/>
        {!last && !directSelection(kind) && keyMode!=="replace" && Badge &&
          <span className="selection-badge"><Badge aria-hidden="true"/></span>}
      </button>
      {last ? <button type="button" className="selection-arrow" title={t("advanced")} aria-label={t("advanced")}
        tabIndex={active?0:-1} aria-haspopup="dialog" onClick={()=>open("advanced")}><CaretDown weight="bold"/></button> :
        menu===index && active && <CompactActionMenu open align="left" ariaLabel={label(kind)} onClose={()=>setMenu(null)}
          items={[
            ...(directSelection(kind)?[]:selectionModes.map(mode=>({id:mode,icon:modes[mode],
              label:t(mode)+(shortcuts[mode]?" · "+shortcuts[mode]:""),onSelect:()=>run(kind,mode)}))),
            ...links.filter(k=>k!==kind).map(k=>({id:k,label:label(k),icon:icons[k],onSelect:()=>run(k)})),
            {id:"advanced",icon:Funnel,label:t("advanced"),onSelect:()=>open("advanced")},
            {id:"edit",icon:PencilSimple,label:t("custom"),onSelect:()=>open("grid",index)}
          ]}/>}
    </div>;
  })}</>;
}

export function SelectionBanner({tools}:{tools:SelectionTools}) {
  const {t,label,pins,open,click,pending}=tools;
  return <>
    <div className="sel-banner-bar"><SelectionAll/><strong>{t("assistant")}</strong>
      <button type="button" title={t("pins")} aria-label={t("pins")} onClick={()=>open("shortcuts")}><PencilSimple/></button>
      <button type="button" onClick={()=>open("advanced")}>{t("advanced")}<CaretDown/></button>
    </div>
    <div className="sel-pins">{pins.map(kind=>{
      const Icon=icons[kind];
      return <button type="button" key={kind} data-selection={kind} title={label(kind)} disabled={pending}
        onClick={event=>click(kind,event)} aria-label={label(kind)}><Icon aria-hidden="true"/><span>{kind==="family"?t("familyShort"):label(kind)}</span></button>;
    })}</div>
  </>;
}

export function SelectionPanel({tools,view}:{tools:SelectionTools;view:View}) {
  const {t,label,pins,grid,open,slot,run,save,pending,close}=tools;
  const editing=view!=="advanced";
  const [draft,setDraft]=useState([...(view==="grid"?grid:pins)]);
  const [picked,setPicked]=useState(slot);
  const [query,setQuery]=useState("");
  const [mode,setMode]=useState<SelectionMode>("replace");
  const [dragOver,setDragOver]=useState<number|null>(null);
  const search=useRef<HTMLInputElement>(null);
  const drag=useRef<number|null>(null);
  const title=t(view==="grid"?"custom":view==="shortcuts"?"pins":"advanced");
  const groups=(Object.keys(selectionGroups) as (keyof typeof selectionGroups)[]).map(section=>{
    const items:readonly SelectionKind[]=selectionGroups[section];
    return {section,items:items.filter(kind=>(view!=="grid" || kind!=="all") &&
      [t(section),...Object.values(selectionLabels[kind])].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))};
  }).filter(group=>group.items.length);
  useEffect(()=>{
    const opener=document.activeElement;
    search.current?.focus();
    return ()=>{if(opener instanceof HTMLElement) opener.focus();};
  },[]);
  function choose(kind:SelectionKind) {
    if (editing) {
      setDraft(current=>assignSlot(current,picked,kind));
    } else run(kind,selectionGroups.quick.some(k=>k===kind) ? "replace" : mode);
  }
  return <SelectionDialog close={close} title={title}>
      <header><Funnel aria-hidden="true"/><h2>{title}</h2>
        {!editing && <><button type="button" title={t("custom")} aria-label={t("custom")} onClick={()=>open("grid")}><GridNine/><span className="sel-grid-label">{t("custom")}</span></button>
          <button type="button" title={t("pins")} aria-label={t("pins")} onClick={()=>open("shortcuts")}><PencilSimple/></button></>}
        <button type="button" title={t("close")} aria-label={t("close")} onClick={close}><X/></button>
      </header>
      {editing && <><div className="sel-slots" data-grid={view==="grid"}>
        {draft.map((key,i)=>{
          const Icon=icons[key];
          return <button key={i} type="button" title={label(key)} aria-pressed={picked===i} onClick={()=>setPicked(i)}
            data-drop={dragOver===i || undefined} draggable onDragStart={event=>{drag.current=i;event.dataTransfer.setData("text/plain",key);event.dataTransfer.effectAllowed="move";}}
            onDragOver={event=>{event.preventDefault();if(drag.current!==null)setDragOver(i);}} onDragEnd={()=>{drag.current=null;setDragOver(null);}}
            onDrop={event=>{event.preventDefault();setDragOver(null);if(drag.current!==null){setDraft(assignSlot(draft,i,draft[drag.current]));setPicked(i);drag.current=null;}}}>
            <Icon/><span>{label(key)}</span></button>;
        })}
        {view==="grid" && <button disabled type="button"><SelectionAll/>{label("all")}</button>}
      </div><small>{t("choose")}</small></>}
      <label className="sel-search"><MagnifyingGlass/><input ref={search} placeholder={t("find")} aria-label={t("find")}
        value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
          if(e.key==="Enter" && !e.nativeEvent.isComposing && groups.length===1 && groups[0].items.length===1) choose(groups[0].items[0]);
        }}/></label>
      {!editing && <div className="sel-modes">{selectionModes.map(op=>{
        const ModeIcon=modes[op];
        return <button type="button" key={op} aria-pressed={mode===op} onClick={()=>setMode(op)}><ModeIcon/>{t(op)}</button>;
      })}</div>}
      <div className="sel-list" key={query}>
        {!groups.length && <p>{t("noResult")}</p>}
        {groups.map(({section,items})=><section key={section}>
          <h3>{t(section)}{section==="locks" && !editing && <small>{t("lockNote")}</small>}{section==="quick" && !editing && <small>{t("global")}</small>}</h3>
          <div>{items.map(kind=>{
            const Icon=icons[kind];
            const note=needsSeed(kind) ? t("activeonly") : "";
            return <button type="button" key={kind} data-kind={kind} disabled={pending}
              title={note ? label(kind)+" · "+note : label(kind)}
              aria-pressed={editing?draft[picked]===kind:undefined}
              onClick={()=>choose(kind)}>
              <Icon aria-hidden="true"/><span>{label(kind)}</span>
            </button>;
          })}</div>
        </section>)}
      </div>
      {editing && <footer><button type="button" onClick={()=>setDraft([...(view==="grid"?defaultGrid:defaultShortcuts)])}>
          <ArrowClockwise/>{t("reset")}</button>
        <button type="button" onClick={close}>{t("cancel")}</button>
        <button type="button" className="sel-save" onClick={()=>save(view,draft)}><Check/>{t("save")}</button>
      </footer>}
  </SelectionDialog>;
}

export function SelectionDialog({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}) {
  return createPortal(<div className="sel-shade" onMouseDown={e=>{if(e.currentTarget===e.target)close();}}
    onKeyDown={event=>{
      if(event.nativeEvent.isComposing) return;
      event.stopPropagation();
      if(event.key==="Escape"){event.preventDefault();close();}
      if(event.key==="Tab"){
        const nodes=Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input:not(:disabled),button:not(:disabled)"));
        const first=nodes[0], last=nodes[nodes.length-1];
        if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
        if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
      }
    }}>
    <section className="sel-panel" role="dialog" aria-modal="true" aria-label={title}>
      {children}
    </section>
  </div>,document.body);
}
