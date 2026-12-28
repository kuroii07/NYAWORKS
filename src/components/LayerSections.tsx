import {useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent} from "react";
import {CaretDown, DotsSixVertical, House, Minus, SlidersHorizontal, PencilSimple, BookmarksSimple, Trash} from "@phosphor-icons/react";
import type {MarkerShortcut} from "../actions/layerTools";
import {connectionCopy,markerCopy,mirrorCopy} from "../i18n/layerTools";
import {getPointerAutoScrollDelta, hasPointerDragExceededThreshold} from "../interactions/pointerReorder";
import {getActiveHomeLayout} from "../settings/homeSettingsStorage";
import {useSettings} from "../settings/SettingsProvider";
import {isHomeFavorite, toggleHomeFavorite} from "../homeLayouts/layoutOperations";
import {isKnownHomeToolId} from "../homeLayouts/catalog";
import {useToast} from "../notifications/ToastProvider";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import type {ToolId} from "../i18n/types";
import {CompactActionMenu} from "./CompactActionMenu";

const layerDefaults=["manage","display","order","time","transform","arrangement","properties","create","spatial"] as const;
const animationDefaults=["keyframes","curves"] as const;
export type SectionId=typeof layerDefaults[number] | typeof animationDefaults[number];
type Layout={order:SectionId[]; collapsed:SectionId[]};
function readLayout(storageKey:string,defaults:readonly SectionId[]):Layout {
  try {
    const stored=JSON.parse(window.localStorage.getItem(storageKey) || "{}");
    const valid=(items:unknown):SectionId[]=>Array.isArray(items)
      ? items.filter((v,i)=>defaults.includes(v) && items.indexOf(v)===i) : [];
    const order=valid(stored.order);
    if (!order.includes("time") && order.includes("order")) order.splice(order.indexOf("order")+1,0,"time");
    if (!order.includes("arrangement") && order.includes("transform")) order.splice(order.indexOf("transform")+1,0,"arrangement");
    if (!order.includes("properties") && order.includes("arrangement")) order.splice(order.indexOf("arrangement")+1,0,"properties");
    return {order:order.concat(defaults.filter(id=>!order.includes(id))),collapsed:valid(stored.collapsed)};
  } catch {return {order:[...defaults],collapsed:[]};}
}

type Drop={source:SectionId; target:SectionId; after:boolean};
type Section={title:string; content:ReactNode};

type SectionProps = {animation:true;sections:Record<typeof animationDefaults[number],Section>} |
  {animation?:false;sections:Record<typeof layerDefaults[number],Section>;onConnection:()=>void;onMirror:()=>void;onMarker:(mode:MarkerShortcut)=>void};
export function LayerSections(props:SectionProps) {
  const sections:Partial<Record<SectionId,Section>>=props.sections;
  const storageKey=props.animation?"nyaworks.animation.sections.v1":"nyaworks.layers.sections.v1";
  const {languageId,copy}=useLanguage();
  const locale=selectionLocale(languageId);
  const {homeSettings,updateHomeSettings}=useSettings();
  const {toast}=useToast();
  const [layout,setLayout]=useState(()=>readLayout(storageKey,props.animation?animationDefaults:layerDefaults));
  const [drop,setDrop]=useState<Drop|null>(null);
  const [menu,setMenu]=useState<{id:ToolId;anchor:HTMLElement}|null>(null);
  const container=useRef<HTMLDivElement>(null);
  const stopDrag=useRef<(()=>void)|null>(null);
  const suppressClick=useRef(false);
  const pinned=menu && isHomeFavorite(getActiveHomeLayout(homeSettings),menu.id);
  useEffect(()=>{
    try {window.localStorage.setItem(storageKey,JSON.stringify(layout));} catch { /* In-memory layout remains usable. */ }
  },[layout]);
  useEffect(()=>()=>stopDrag.current?.(),[]);

  function reorder({source,target,after}:Drop) {
    if (source===target) return;
    setLayout(prev=>{
      const order=prev.order.filter(id=>id!==source);
      order.splice(order.indexOf(target)+Number(after),0,source);
      return {...prev,order};
    });
  }

  function begin(event:ReactPointerEvent<HTMLElement>,source:SectionId) {
    if (event.button!==0 || stopDrag.current) return;
    const list=container.current!;
    const scroller=list.closest<HTMLElement>(".layers-page");
    const pointer=event.pointerId;
    const origin={x:event.clientX,y:event.clientY};
    const header=event.currentTarget;
    const cards=Array.from(list.querySelectorAll<HTMLElement>("[data-layer-section]"));
    let dragging=false, y=origin.y, frame=0;
    let current:Drop|null=null;
    suppressClick.current=false;
    function locate() {
      const card=cards.find(node=>y<node.getBoundingClientRect().bottom) ?? cards[cards.length-1];
      const rect=card.getBoundingClientRect();
      const target=card.dataset.layerSection as SectionId;
      const after=y>=rect.top+rect.height/2;
      if (current?.target===target && current.after===after) return;
      current={source,target,after};
      setDrop(current);
    }
    function scroll() {
      frame=0;
      if (!dragging || !scroller) return;
      const delta=getPointerAutoScrollDelta(y,scroller.getBoundingClientRect());
      if (!delta) return;
      const before=scroller.scrollTop;
      scroller.scrollTop+=delta;
      if (before!==scroller.scrollTop) {
        locate();
        frame=requestAnimationFrame(scroll);
      }
    }
    function move(e:PointerEvent) {
      if (e.pointerId!==pointer) return;
      y=e.clientY;
      if (!dragging) {
        if (!hasPointerDragExceededThreshold(origin,{x:e.clientX,y},6)) return;
        dragging=true;
        suppressClick.current=true;
        header.setPointerCapture?.(pointer);
      }
      e.preventDefault();
      locate();
      if (!frame && scroller) frame=requestAnimationFrame(scroll);
    }
    function stop() {
      dragging=false;
      if (frame) cancelAnimationFrame(frame);
      if (header.hasPointerCapture?.(pointer)) header.releasePointerCapture(pointer);
      stopDrag.current=null;
      setDrop(null);
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",up);
      window.removeEventListener("pointercancel",stop);
      window.removeEventListener("blur",stop);
      window.removeEventListener("keydown",escape);
    }
    function up(e:PointerEvent) {
      if (e.pointerId!==pointer) return;
      if (dragging && current) reorder(current);
      stop();
    }
    function escape(e:KeyboardEvent) { if(e.key==="Escape") stop(); }
    stopDrag.current=stop;
    window.addEventListener("pointermove",move);
    window.addEventListener("pointerup",up);
    window.addEventListener("pointercancel",stop);
    window.addEventListener("blur",stop);
    window.addEventListener("keydown",escape);
  }

  return <div className="layer-sections" data-dragging={!!drop || undefined} ref={container} onContextMenu={event=>{
    const anchor=(event.target as Element).closest<HTMLElement>("button[data-home-tool]");
    const id=anchor?.dataset.homeTool;
    if (!anchor || !isKnownHomeToolId(id)) return;
    event.preventDefault();
    setMenu({id,anchor});
  }}>
    {layout.order.map((id,i)=>{
      const collapsed=layout.collapsed.includes(id);
      const {title,content}=sections[id]!;
      return <details key={id} className="layer-group" open={!collapsed} data-layer-section={id}
        data-moving={drop?.source===id || undefined}
        data-insert={drop?.target===id && drop.source!==id ? drop.after?"after":"before" : undefined}>
        <summary onPointerDown={event=>begin(event,id)} onClick={event=>{
          event.preventDefault();
          if (suppressClick.current && event.detail!==0) return;
          setLayout(prev=>({...prev,collapsed:collapsed ? prev.collapsed.filter(v=>v!==id) : [...prev.collapsed,id]}));
        }} onKeyDown={event=>{
          if (!event.altKey || (event.key!=="ArrowUp" && event.key!=="ArrowDown")) return;
          event.preventDefault();
          const after=event.key==="ArrowDown";
          const target=layout.order[i+(after?1:-1)];
          if (target) reorder({source:id,target,after});
        }}>
          <span>{title}</span>
          {layout.order.length>1 && <span className="layer-grip" title={layerPageCopy.drag[locale]}><DotsSixVertical aria-hidden="true"/></span>}
          <CaretDown className="layer-caret" aria-hidden="true"/>
        </summary>
        {content}
      </details>;
    })}
    {menu && <CompactActionMenu open anchorElement={menu.anchor} ariaLabel={copy.home.toolLabels[menu.id]}
      onClose={()=>setMenu(null)} items={[{
        id:"home-favorite", icon:pinned?Minus:House, label:(pinned?layerPageCopy.unpin:layerPageCopy.pin)[locale],
        onSelect:()=>{
          updateHomeSettings(toggleHomeFavorite(homeSettings,menu.id));
          toast.success((pinned?layerPageCopy.unpinned:layerPageCopy.pinned)[locale],{duration:1600});
        }
      },...(!props.animation && menu.id==="mirrorLayers" ? [{
        id:"mirror-settings",icon:SlidersHorizontal,label:mirrorCopy.settings[locale],onSelect:props.onMirror
      }] : []),...(!props.animation && menu.id==="connectLayers" ? [{
        id:"connection-settings",icon:SlidersHorizontal,label:connectionCopy.settings[locale],onSelect:props.onConnection
      }] : []),...(!props.animation && menu.id==="addMarker" ? (["edit","batch","remove"] as const).map(mode=>({
        id:"marker-"+mode,icon:mode==="edit"?PencilSimple:mode==="batch"?BookmarksSimple:Trash,
        label:markerCopy[mode][locale],danger:mode==="remove",onSelect:()=>props.onMarker(mode)
      })) : [])]}/>}
  </div>;
}
