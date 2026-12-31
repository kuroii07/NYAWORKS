import {useState} from "react";
import {CheckSquare,Square} from "@phosphor-icons/react";
import type {MatchField,MatchRequest,SizeRow} from "./model";
import type {Locale} from "./presets";
import type {SizeSession} from "./SizeDialog";
import {sizeText} from "./copy";
import {compText} from "../i18n/compositions";

const primary:MatchField[]=["sizeTab","rate","duration","bgColor"];
const extra:MatchField[]=["displayStartFrame","motionBlur","shutterAngle","shutterPhase","frameBlending","preserveNestedFrameRate","preserveNestedResolution"];
const fps=(frame:number)=>+(1/frame).toFixed(4)+" FPS";
const seconds=(s:number)=>+s.toFixed(5)+" s";
const size=(r:SizeRow)=>r.width+" × "+r.height;
const messages={...compText,...sizeText};
type Draft={token:string;source:number;fields:MatchField[];excluded:number[]};
function toggle<T>(values:T[],key:T){return values.includes(key)?values.filter(x=>x!==key):[...values,key];}

export function useMatch(review:SizeSession,locale:Locale,active:boolean){
  const {rows,token}=review;
  const [draft,set]=useState<Draft>();
  if(!active)return null;
  const t=(key:keyof typeof messages)=>messages[key][locale];
  const sourceId=draft?.token===token || review.applied?.key==="compOptions"?draft?.source:undefined;
  const source=rows.find(r=>r.id===sourceId)||rows[0];
  const state:Draft=draft?.token===token?draft:{token,source:source.id,fields:[],excluded:[]};
  const {fields,excluded}=state;
  const targets=rows.filter(r=>r.id!==source.id);
  const request:MatchRequest={op:"match",token,source:source.id,targets:targets.filter(r=>!excluded.includes(r.id)).map(r=>r.id),fields};
  const name=(r:SizeRow)=>rows.some(x=>x.id!==r.id && x.name===r.name)?r.name+" · #"+r.id:r.name;
  function value(r:SizeRow,key:MatchField){
    if(key==="sizeTab")return size(r);
    if(key==="rate")return fps(r.frame);
    if(key==="duration")return seconds(r.seconds);
    const v=r.options?.[key];
    if(v===undefined)return "—";
    if(Array.isArray(v))return "#"+v.map(n=>Math.round(n*255).toString(16).padStart(2,"0")).join("").toUpperCase();
    if(typeof v==="boolean")return t(v?"enable":"disable");
    return String(v)+(key==="displayStartFrame"?"":"°");
  }
  function field(k:MatchField){
    const checked=fields.includes(k),Icon=checked?CheckSquare:Square;
    const disabled=k!=="sizeTab" && k!=="rate" && k!=="duration" && rows.some(r=>r.options?.[k]===undefined);
    return <button key={k} type="button" role="checkbox" aria-checked={checked} data-field={k}
      disabled={disabled} onClick={()=>set({...state,fields:toggle(fields,k)})}>
      <Icon size={15} weight={checked?"fill":"regular"}/><span>{t(k)}<b>{value(source,k)}</b></span>
    </button>;
  }
  const previews=targets.map(row=>{
    const checked=!excluded.includes(row.id);
    const rate=fields.includes("rate") && Math.abs(1/source.frame-1/row.frame)>=.00005;
    const frame=rate?source.frame:row.frame;
    const end=rate||fields.includes("duration")?Math.round((fields.includes("duration")?source.seconds:row.seconds)/frame)*frame:row.seconds;
    const start=fields.includes("displayStartFrame")?source.options?.displayStartFrame:undefined;
    const range=end<frame*.999999 || end>10800.000001;
    const invalidStart=start!==undefined && (start*frame< -10800.000001 || start*frame>86339.000001);
    const affected=end<row.seconds-row.frame/100?row.layers.filter(l=>l.end>end+row.frame/100):[];
    const diff=fields.filter(k=>{
      if(k==="rate")return rate;
      if(k==="duration")return false;
      if(k==="sizeTab")return size(source)!==size(row);
      if(k==="bgColor")return source.options!.bgColor.some((v,i)=>Math.abs(row.options!.bgColor[i]-v)>.00001);
      return row.options?.[k]!==source.options?.[k];
    }).map(k=>t(k)+" · "+value(row,k)+" → "+value(source,k));
    if(Math.abs(end-row.seconds)>row.frame/100)diff.push(t("duration")+" · "+seconds(row.seconds)+" → "+seconds(end));
    const Icon=checked?CheckSquare:Square;
    return {changed:checked && !!diff.length,invalid:checked && (range||invalidStart),
      body:<button key={row.id} type="button" role="checkbox" aria-checked={checked} data-target={row.id}
        onClick={()=>set({...state,excluded:toggle(excluded,row.id)})}>
        <Icon size={15} weight={checked?"fill":"regular"}/><span><b>{name(row)}</b>
          {!checked?t("skipped"):!fields.length?size(row)+" · "+fps(row.frame)+" · "+seconds(row.seconds):
            diff.length?diff.map(s=><span key={s}>{s}</span>):t("same")}
          {checked && (range||invalidStart) && <span className="sz-warn" role="alert">{t(range?"range":"startRange")}</span>}
          {checked && affected.length>0 && <span className="sz-warn">{t("affected")} × {affected.length} · {affected.map(l=>l.name).join(" · ")}</span>}
        </span></button>};
  });
  const count=previews.filter(p=>p.changed).length;
  const body=rows.length<2?<div className="sz-warn" role="status">{t("matchHint")}</div>:<div className="co-options co-match">
    <div className="co-head"><b>{t("matchFrom")}</b><button type="button" disabled={!fields.length && !excluded.length}
      onClick={()=>set({...state,fields:[],excluded:[]})}>{t("clearOptions")}</button></div>
    <div className="sz-sources">{rows.map(r=><button key={r.id} type="button" data-source={r.id} aria-pressed={source===r}
      onClick={()=>{if(source!==r)set({token,source:r.id,fields:[],excluded:[]});}}>{name(r)}</button>)}</div>
    <div className="cm-fields">{primary.map(field)}</div>
    <details><summary>{t("matchExtra")} · {extra.filter(k=>fields.includes(k)).length}</summary>
      <div className="cm-fields">{extra.map(field)}</div>
    </details>
    {fields.includes("sizeTab") && <small>{t("matchCanvas")}</small>}
    {(fields.includes("rate")||fields.includes("duration")) && <small>{t("matchRound")}</small>}
    <div className="co-head"><b>{t("matchTo")}</b><strong>{t("changedComps")} · {count} / {targets.length}</strong></div>
    <div className="cm-targets">{previews.map(p=>p.body)}</div>
    <small>{t("matchScope")}</small>
  </div>;
  return {body,request,label:t("matchApply")+(count?" × "+count:""),disabled:!count||previews.some(p=>p.invalid)||!!review.needsRefresh};
}
