import { useEffect, useRef, useState } from "react";
import { ArrowClockwise, LockKey, MagnifyingGlass, X } from "@phosphor-icons/react";
import type { LockSnapshot } from "../actions/layerLocks";
import { SelectionDialog, type SelectionTools } from "./SelectionTools";

export function LockedLayersPanel({list,tools}:{list:LockSnapshot;tools:SelectionTools}) {
  const {label,t,pending,run,closeLocks}=tools;
  const input=useRef<HTMLInputElement>(null);
  const checkAll=useRef<HTMLInputElement>(null);
  const [query,setQuery]=useState("");
  const [checked,setChecked]=useState<Set<number>>(new Set());
  useEffect(()=>{
    const opener=document.activeElement;
    input.current?.focus();
    return ()=>{if (opener instanceof HTMLElement) opener.focus();};
  },[]);
  useEffect(()=>{
    setQuery("");
    setChecked(new Set(list.all ? list.layers.map(l=>l.id) : []));
  },[list]);
  const search=query.trim().toLowerCase();
  const exactIndex=/^#\d+$/.test(search);
  const visible=list.layers.filter(l=>exactIndex
    ? l.index===Number(search.slice(1))
    : l.name.toLowerCase().includes(search) || String(l.index)===search);
  // Hidden checkmarks never contribute to a write.
  const ids=visible.filter(l=>checked.has(l.id)).map(l=>l.id);
  const all=ids.length>0 && ids.length===visible.length;
  useEffect(()=>{
    if (checkAll.current) checkAll.current.indeterminate=ids.length>0 && !all;
  },[all,ids.length]);
  function toggle(targets:number[],value:boolean) {
    setChecked(current=>{
      const next=new Set(current);
      for (const id of targets) value ? next.add(id) : next.delete(id);
      return next;
    });
  }
  function apply(select:boolean) {
    if (ids.length) void run(list.all?"unlockAll":"locked","replace",{compId:list.compId,ids,select});
  }
  const title=label(list.all?"unlockAll":"locked");
  const close=()=>{if (!pending) closeLocks();};
  return <SelectionDialog close={close} title={title}>
    <header>
      <LockKey aria-hidden="true"/><h2>{title} · {list.layers.length}</h2>
      <button type="button" title={t("refresh")} aria-label={t("refresh")} disabled={pending}
        onClick={()=>run("locked")}><ArrowClockwise/></button>
      <button type="button" title={t("close")} aria-label={t("close")} disabled={pending} onClick={close}><X/></button>
    </header>
    <small className="lock-comp" title={list.compName}>{list.compName}</small>
    <label className="sel-search"><MagnifyingGlass/>
      <input ref={input} placeholder={t("lockFind")} aria-label={t("lockFind")} value={query}
        readOnly={pending} onChange={e=>setQuery(e.target.value)}/>
    </label>
    <label className="lock-row lock-check-all">
      <input type="checkbox" ref={checkAll} checked={all} disabled={pending || !visible.length}
        onChange={e=>toggle(visible.map(l=>l.id),e.target.checked)}/>
      {t("checkVisible")} ({visible.length})
      <small aria-live="polite">{t("checked").replace("{n}",String(ids.length))}</small>
    </label>
    <div className="sel-list lock-list" key={query}>
      {!visible.length && <p>{t("noLayers")}</p>}
      {visible.map(l=><label key={l.id} className="lock-row" data-checked={checked.has(l.id)} title={l.name}>
        <input type="checkbox" checked={checked.has(l.id)} disabled={pending}
          onChange={e=>toggle([l.id],e.target.checked)}/>
        <small>#{l.index}</small><span>{l.name}</span>
      </label>)}
    </div>
    <footer className="lock-actions">
      <button type="button" onClick={close} disabled={pending}>{t("cancel")}</button>
      <button type="button" onClick={()=>apply(false)} disabled={pending || !ids.length}>{t("unlock")}</button>
      <button type="button" className="sel-save" onClick={()=>apply(true)} disabled={pending || !ids.length}>{t("unlockSelect")}</button>
    </footer>
  </SelectionDialog>;
}
