import { useState } from "react";
import { LinkSimple, LinkSimpleBreak } from "@phosphor-icons/react";
import type { LayerToolReview } from "../actions/layerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText, valueText } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import { operations, previewValues, validEdit } from "../layers/keyValues";
import { AppDialog } from "./AppDialog";
import "./valueDialog.css";

type Props={
  review:Extract<LayerToolReview,{key:"valueKeys"}>;
  pending:boolean;
  onClose:()=>void;
  onRead:()=>void;
  onApply:(spec:number[])=>void;
};
const num=(n:number)=>String(Number(n.toFixed(4)));
const format=(v:number[])=>v.map(num).join(", ");
const parse=(s:string)=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s.trim())?Number(s):NaN;

export function ValueDialog({review:{rows},pending,onClose,onRead,onApply}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof valueText)=>valueText[key][locale];
  const groups=new Map<number,Set<number>>();
  for(const r of rows){
    if(!groups.has(r.kind))groups.set(r.kind,new Set());
    groups.get(r.kind)!.add(r.dimensions);
  }
  const kinds=Array.from(groups.keys());
  const [kind,setKind]=useState(kinds[0]);
  const [op,setOp]=useState(0);
  const [inputs,setInputs]=useState(["0","0","0","0"]);
  const row=rows.find(r=>r.kind===kind)!;
  const axes=groups.get(kind)!;
  const dimensions=Math.max(...axes);
  const mixed=axes.size>1;
  const [linked,setLinked]=useState(row.match==="ADBE Scale");
  const linkLabel=dimensions===3?t("linkedXYZ"):t("linked");
  const vector=dimensions>1;
  const unit=row.units||"";
  const prop=row.property;
  function reset(k:number,o:number){
    const value=o===1?"1":o===2?"":"0";
    setKind(k);setOp(o);setInputs([value,value,value,value]);
    if(kind!==k) {
      const next=rows.find(r=>r.kind===k);
      setLinked(next?.match==="ADBE Scale");
    }
  }
  function change(i:number,value:string){
    setInputs(inputs.map((s,j)=>linked || j===i?value:s));
  }
  const spec=[kind,op,...inputs.slice(0,dimensions).map(parse)];
  const ready=validEdit(spec,dimensions);
  const {items,invalid,changed}=previewValues(rows,spec);
  const warning=!spec.every(Number.isFinite)?t("invalid"):!ready?t("range"):invalid?t("range"):null;
  const layers=new Set(items.map(item=>item.row.index)).size;
  const summary=keyframeText.summary[locale].replace("{l}",String(layers)).replace("{n}",String(items.length));
  const field=(i:number)=>{
    const label=vector?(dimensions===4?["R","G","B","A"]:["X","Y","Z"])[i]:prop;
    return <label key={i}><span>{label}</span>
      <input type="text" inputMode="decimal" aria-label={label} value={inputs[i]} onFocus={e=>e.target.select()}
        aria-invalid={!Number.isFinite(parse(inputs[i]))} onChange={e=>change(i,e.target.value)}
        onKeyDown={e=>{
          if(e.key==="ArrowUp" || e.key==="ArrowDown"){
            e.preventDefault();
            const step=e.shiftKey?10:op===1?0.1:1;
            change(i,num((parse(inputs[i])||0)+(e.key==="ArrowUp"?step:-step)));
          }
        }}/>
      <span>{op===1?"×":dimensions===3?"":unit}</span>
    </label>;
  };
  return <AppDialog className="layer-options value-dialog" title={t("label")} headerAction={<span>{summary}</span>} onClose={onClose}
    tertiaryAction={{label:keyframeText.read[locale],disabled:pending,onClick:onRead}}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:keyframeText.apply[locale],disabled:pending || !!warning || !changed,onClick:()=>onApply(spec)}}>
    {kinds.length>1 && <div className="layer-options__choices value-tabs">
        {kinds.map(k=>{const item=rows.find(r=>r.kind===k)!;return <button key={k} aria-pressed={kind===k} onClick={()=>reset(k,0)}>{item.property}{groups.get(k)!.size>1?"":item.dimensions===4?" · RGBA":item.dimensions>1?` · ${item.dimensions}D`:""}</button>;})}
    </div>}
    <div className="layer-options__choices value-ops">
      {operations.map((id,i)=><button key={id} aria-pressed={op===i} onClick={()=>reset(kind,i)}>
        <b aria-hidden="true">{["±","×","="][i]}</b>{t(id)}</button>)}
    </div>
    {mixed && <div className="value-mixed">{t("mixed")}</div>}
    <div className={`value-fields value-fields--${dimensions}`}>
      {inputs.slice(0,dimensions).map((_,i)=>field(i))}
      {(dimensions===2 || (dimensions===3 && row.match==="ADBE Scale")) && <button aria-pressed={linked} aria-label={linkLabel} title={linkLabel}
        onClick={()=>{if(!linked)setInputs([inputs[0],inputs[0]]);setLinked(!linked);}}>
        {linked?<LinkSimple size={16}/>:<LinkSimpleBreak size={16}/>}</button>}
    </div>
    <div className="value-list" key={kind}>
      <div className="value-head"><span>{t("frame")}</span><span>{t("before")}</span><span>{t("after")} {unit&&`· ${unit}`}</span></div>
      {items.map(({row,next,bad},i)=><div key={i} className="value-row" data-invalid={ready && bad}>
        <span title={"#"+row.index+" "+row.name}>{mixed && <b>{row.dimensions}D</b>}<strong>{row.name}</strong><small>{num(row.frame)}f</small></span>
        <span title={row.values.join(", ")}>{format(row.values)}</span>
        <output title={ready?next.join(", "):""}>{ready?format(next):"—"}</output>
      </div>)}
    </div>
    {(!mixed || warning) && <div className="layer-options__note" role={warning?"alert":"status"}>{warning || t("scope").replace("{p}",prop)}</div>}
  </AppDialog>;
}
