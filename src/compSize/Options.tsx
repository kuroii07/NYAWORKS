import {useState} from "react";
import type {Locale} from "./presets";
import type {SizeSession} from "./SizeDialog";
import type {CompOptions,OptionsRequest} from "./model";
import {sizeText} from "./copy";
import {compText} from "../i18n/compositions";

const switches=["motionBlur","frameBlending","preserveNestedFrameRate","preserveNestedResolution"] as const;
const angles=["shutterAngle","shutterPhase"] as const;
const palette=["000000","FFFFFF","808080","00FF00","0000FF"];
const hex=(rgb:number[])=>rgb.map(v=>Math.round(255*v).toString(16).padStart(2,"0")).join("").toUpperCase();
type OptionValue=CompOptions[keyof CompOptions];
const same=(a:OptionValue,b:OptionValue)=>Array.isArray(a)
  ? Array.isArray(b)&&a.every((v,i)=>Math.abs(v-b[i])<=.00001) : a===b;
type Fields=Partial<Record<keyof CompOptions,string>>;
export function useOptions(review:SizeSession,locale:Locale){
  const t=(k:keyof typeof sizeText)=>sizeText[k][locale];
  const [draft,setDraft]=useState<{token:string;fields:Fields}>({token:"",fields:{}});
  const {rows,token}=review;
  // A draft belongs to one reviewed target set. Never carry it over to a new selection.
  const fields:Fields=draft.token===token?draft.fields:{};
  function change(key:keyof CompOptions,value:string){
    setDraft({token,fields:{...fields,[key]:value}});
  }
  const changes:Partial<CompOptions>={};
  const color=(fields.bgColor||"").trim().replace(/^#/,"");
  let invalid=false;
  if(fields.bgColor){
    if(!/^[0-9a-f]{6}$/i.test(color))invalid=true;
    else changes.bgColor=[0,2,4].map(i=>parseInt(color.slice(i,i+2),16)/255);
  }
  for(const key of angles){
    const input=fields[key];
    if(!input)continue;
    const n=Number(input);
    if(!/^-?\d+$/.test(input)||n<(key==="shutterPhase"?-360:0)||n>(key==="shutterPhase"?360:720))invalid=true;
    else changes[key]=n;
  }
  const supportsStart=rows.every(r=>r.options?.displayStartFrame!==undefined);
  const frameInput=fields.displayStartFrame||"";
  // The longest frame duration gives the common range for mixed frame rates.
  const frame=rows.reduce((longest,r)=>Math.max(longest,r.frame),0);
  const minFrame=Math.ceil(-10800.000001/frame),maxFrame=Math.floor(86339.000001/frame);
  const start=Number(frameInput);
  const badStart=!!frameInput && (!supportsStart || !/^-?\d+$/.test(frameInput) || start<minFrame || start>maxFrame);
  if(frameInput && !badStart)changes.displayStartFrame=start;
  for(const key of switches)if(fields[key])changes[key]=fields[key]==="on";
  const keys=Object.keys(changes) as (keyof CompOptions)[];
  const changed=rows.filter(r=>r.options && keys.some(k=>!same(r.options![k],changes[k]!)));
  const ready=rows.every(r=>r.options);
  function current(key:keyof CompOptions){
    const first=rows[0].options![key];
    if(rows.some(r=>!same(r.options![key],first)))return t("mixed");
    return Array.isArray(first)?"#"+hex(first):typeof first==="boolean"?t(first?"enable":"disable"):key==="displayStartFrame"?String(first):first+"°";
  }
  function label(key:keyof CompOptions){
    return <div className="co-label">{t(key)}<small>{current(key)}</small></div>;
  }
  function toggle(key:typeof switches[number]){
    return <div className="co-row" key={key} data-option={key}>
      {label(key)}
      <div className="co-segments" role="group" aria-label={t(key)}>
        {(["","on","off"] as const).map(v=><button type="button" key={v} aria-pressed={(fields[key]||"")===v}
          onClick={()=>change(key,v)}>{t(!v?"unchanged":v==="on"?"enable":"disable")}</button>)}
      </div>
    </div>;
  }
  const request:OptionsRequest={op:"options",token,changes};
  const body=!ready?<div role="alert" className="sz-warn">{compText.failed[locale]}</div>:<div className="co-options">
    <div className="co-head"><b>{review.project?compText.project[locale]:compText.active[locale]} × {rows.length}</b>
      <button type="button" disabled={!Object.values(fields).some(Boolean)} onClick={()=>setDraft({token,fields:{}})}>{t("clearOptions")}</button></div>
    <div className="co-group co-start" data-option="displayStartFrame">
      {supportsStart?<>{label("displayStartFrame")}
        <div className="co-start-controls">
          <input type="text" aria-label={t("displayStartFrame")} placeholder={t("unchanged")}
            aria-invalid={badStart} value={frameInput} onFocus={e=>e.currentTarget.select()}
            onChange={e=>change("displayStartFrame",e.target.value)}/>
          <button type="button" aria-pressed={frameInput==="0"} onClick={()=>change("displayStartFrame","0")}>{t("zeroStart")}</button>
          <button type="button" aria-pressed={!frameInput} onClick={()=>change("displayStartFrame","")}>{t("unchanged")}</button>
        </div>
        {badStart?<div role="alert" className="sz-warn">{t("startRange")} · {minFrame} … {maxFrame}</div>:<small>{t("startHint")}</small>}
      </>:<small>{t("startUnavailable")}</small>}
    </div>
    <div className="co-group">
      <div className="co-row co-color">
        {label("bgColor")}
        <div className="co-hex">
          <i style={{background:changes.bgColor?"#"+color:current("bgColor").startsWith("#")?current("bgColor"):undefined}}/>
          <input type="text" aria-label={t("bgColor")} maxLength={7} placeholder={t("unchanged")} spellCheck={false}
            value={fields.bgColor||""} onFocus={e=>e.currentTarget.select()} onChange={e=>change("bgColor",e.target.value)}/>
        </div>
      </div>
      <div className="co-palette">{palette.map(v=><button key={v} type="button" aria-label={"#"+v} title={"#"+v}
        aria-pressed={color.toUpperCase()===v} onClick={()=>change("bgColor",v)}><i style={{background:"#"+v}}/></button>)}
        <button type="button" onClick={()=>change("bgColor","")}>{t("unchanged")}</button>
      </div>
    </div>
    <div className="co-group">
      {toggle("motionBlur")}
      <div className="co-angles">{angles.map(key=><div key={key}>{label(key)}
        <input aria-label={t(key)} type="text" placeholder={key==="shutterAngle"?"0 … 720°":"−360 … 360°"}
          value={fields[key]||""} onFocus={e=>e.currentTarget.select()} onChange={e=>change(key,e.target.value)}/>
      </div>)}</div>
    </div>
    <div className="co-group">{switches.slice(1).map(toggle)}</div>
    {invalid?<div className="sz-warn" role="alert">{t("optionRange")}</div>:<div className="co-impact">
      <strong>{t("changedComps")} · {changed.length} / {rows.length}</strong>
      {changed.length>0 && <span>{changed.map(r=>r.name).join(" · ")}</span>}
    </div>}
    <small>{t("optionScope")}</small>
  </div>;
  return {body,request,label:t("applyOptions"),disabled:!ready||badStart||invalid||!changed.length||!!review.needsRefresh};
}
