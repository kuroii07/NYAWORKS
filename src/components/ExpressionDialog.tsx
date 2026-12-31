import { useState } from "react";
import { AppDialog } from "./AppDialog";
import { useLanguage } from "../i18n/LanguageProvider";
import { selectionLocale } from "../i18n/selection";
import { expressionText, keyframeText, layerToolHints, layerToolLabels } from "../i18n/layerTools";
import type { ExpressionCommand, ExpressionReview, ExpressionRow } from "../actions/layerTools";
import "./expressionDialog.css";

type Props={
  review:ExpressionReview;
  pending:boolean;
  onRead:()=>void;
  onClose:()=>void;
  onApply:(command:ExpressionCommand,picks:number[])=>void;
};

export function ExpressionDialog({review:{key,rows:selection,clip,saved},pending,onRead,onClose,onApply}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(id:keyof typeof expressionText)=>expressionText[id][locale];
  const transfer=key==="transferExpressions", switching=key==="switchExpressions", remove=key==="removeExpressions";
  const [paste,setPaste]=useState(!!clip);
  const [mode,setMode]=useState<"enable"|"disable"|"restore">(
    !selection.length?"restore":selection.some(row=>!row.enabled)?"enable":"disable");
  const restoring=switching && mode==="restore";
  const rows=restoring?saved:selection;
  const [source,setSource]=useState(rows.findIndex(row=>!!row.sample));
  const [excluded,setExcluded]=useState<number[]>([]);
  const [consent,setConsent]=useState(false);
  const copying=transfer && !paste;
  const op:ExpressionCommand=transfer?(copying?"copy":consent?"replace":"paste"):switching?mode:"remove";
  function blocked(row:ExpressionRow){
    if(!transfer)return false;
    return copying?!row.sample:!row.compatible || (!!row.sample && !consent);
  }
  const picks=rows.map((_,i)=>i).filter(i=>copying?i===source:restoring || (!blocked(rows[i]) && !excluded.includes(i)));
  const target=(row:ExpressionRow)=>restoring?row.original:mode==="enable";
  const change=(row:ExpressionRow)=>!switching || (!row.invalid && row.enabled!==target(row));
  const count=picks.filter(i=>change(rows[i])).length;
  const valid=count>0 || restoring;
  const state=(on:boolean)=>t(on?"on":"off");
  const preview=copying?rows[source]:clip;
  const hint=transfer?t(copying?"choose":"codeOnly"):switching?t(restoring?"restoreHelp":"temporary"):remove?t("removeHint"):layerToolHints[key]?.[locale];
  const modes=transfer?["copy","paste"] as const:switching?["enable","disable","restore"] as const:null;
  return <AppDialog className="layer-options expr-dialog" title={layerToolLabels[key][locale]}
    headerAction={<span>{t(transfer?"selected":"affected").replace("{n}",String(count))}</span>}
    onClose={onClose} tertiaryAction={remove?undefined:{label:keyframeText.read[locale],disabled:pending,onClick:onRead}}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:switching?keyframeText.apply[locale]:t(op),disabled:pending||!valid,onClick:()=>onApply(op,picks)}}>
    {modes && <div className="layer-options__choices">
      {modes.map(option=><button type="button" key={option}
        disabled={pending || (option==="paste" && !clip) || (switching && !(option==="restore"?saved:selection).length)}
        aria-pressed={transfer?paste===(option==="paste"):mode===option} onClick={()=>{
          if(option==="copy" || option==="paste"){
            setConsent(false);setExcluded([]);setPaste(option==="paste");
          }else setMode(option);
        }}>{t(option)}</button>)}
    </div>}
    {transfer && preview && <div className="expr-code">
      <div><strong>{preview.name} · {preview.property}</strong><span>{state(preview.enabled)}</span></div>
      <pre>{preview.sample}{preview.sample.length===240?"…":""}</pre>
    </div>}
    <div className="expr-list">{rows.map((row,i)=>{
      const checked=picks.includes(i),disabled=blocked(row) || restoring || pending;
      const before=row.sample?state(row.enabled):t("empty");
      const after=state(target(row));
      const status=row.invalid?t("skip"):transfer && paste && !row.compatible?t("different"):
        !checked || copying?before:remove?t("deleting"):transfer?t(row.sample?"replace":"paste"):
        change(row)?before+" → "+after:before;
      return <label key={i} data-selected={checked && !row.invalid} data-disabled={blocked(row) || row.invalid}
        title={row.name+" · "+row.property+"\n"+row.sample}>
        {!restoring && <input type={copying?"radio":"checkbox"} name="expression-row" disabled={disabled} checked={checked}
          onChange={()=>{
            if(copying)setSource(i);
            else setExcluded(checked?[...excluded,i]:excluded.filter(v=>v!==i));
          }}/>}
        <span><strong>#{row.index}　{row.name}</strong><small>{row.property}</small></span>
        <b>{status}</b>
      </label>;
    })}</div>
    {transfer && paste && rows.some(r=>r.compatible && r.sample) &&
      <label className="expr-confirm"><input type="checkbox" checked={consent} disabled={pending}
        onChange={event=>setConsent(event.target.checked)}/>{t("overwrite")}</label>}
    <div className="layer-options__note" role={remove || consent?"alert":undefined}>{hint}</div>
  </AppDialog>;
}
