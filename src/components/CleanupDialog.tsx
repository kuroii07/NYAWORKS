import type {CleanupReview,CleanupRequest,CleanupSettings} from "../actions/cleanup";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {categories,cleanupText,cleanupLabels,cleanupHints} from "../i18n/cleanup";
import {keyframeText,propertyCopy} from "../i18n/layerTools";
import {AppDialog} from "./AppDialog";
import "./cleanupDialog.css";

type Props={review:CleanupReview;pending:boolean;onClose:()=>void;onRun:(request:CleanupRequest)=>void};

export function CleanupDialog({review,pending,onClose,onRun}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(id:keyof typeof cleanupText,n=0)=>cleanupText[id][locale].replace("{n}",String(n));
  const {key,token,total,options,rows}=review;
  const {mask,fields,selectedOnly,propertiesOnly}=options;
  const batch=key==="batchCleanup";
  const scan=(change:Partial<CleanupSettings>={})=>onRun({op:"scan",mask,fields,selectedOnly,propertiesOnly,...change});
  const switches=(kind:"mask"|"fields")=><div className="cleanup-options">
    {(kind==="mask"?categories:propertyCopy.fields).map((label,i)=>{
      const bit=1<<i;
      const count=kind==="mask"?rows.reduce((sum,r)=>sum+r.items.reduce((s,item)=>s+(item.bit===bit?item.count:0),0),0):0;
      return <button type="button" key={bit} aria-pressed={!!(options[kind]&bit)} disabled={pending}
        onClick={()=>scan({[kind]:options[kind]^bit})}>{label[locale]}{count>0 && <b> · {count}</b>}</button>;
    })}
  </div>;
  return <AppDialog className="layer-options cleanup-dialog" title={cleanupLabels[key][locale]}
    headerAction={<span>{t("affected",total)}</span>} onClose={onClose}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:key==="resetTransforms"?propertyCopy.actions.resetProperties[locale]:t("apply"),
      disabled:pending || !total,onClick:()=>onRun({op:"apply",token,total,confirm:true})}}>
    <div className="layer-options__context"><span title={review.compName}>{review.compName}</span>
      <strong>{propertyCopy.layers[locale].replace("{n}",String(rows.length))}</strong></div>
    {batch && switches("mask")}
    {key==="removeKeys" && <div className="layer-options__choices">
      {(["layers","whole","selected"] as const).map(scope=><button key={scope} type="button"
        aria-pressed={scope===(!propertiesOnly?"layers":selectedOnly?"selected":"whole")} disabled={pending}
        onClick={()=>scan({propertiesOnly:scope!=="layers",selectedOnly:scope==="selected"})}>{t(scope)}</button>)}
    </div>}
    {!!(mask&16) && switches("fields")}
    {!mask?<div className="cleanup-empty">{t("choose")}</div>:
      <div className="cleanup-rows">{rows.map(row=><section key={row.index}>
        <header><strong>#{row.index}　{row.name}</strong>
          <span>{row.locked?t("locked"):row.skipped?t("skipped",row.skipped):!row.items.length?t("empty"):""}</span></header>
        {row.items.map(({bit,label,count},i)=><div key={i}>
          <span>{(batch || !label) && <em>{categories[Math.log2(bit)][locale]}</em>}{label}</span>
          <b>× {count}</b></div>)}
      </section>)}</div>}
    <div className="layer-options__note">{key==="removeKeys"?t("keyNote"):cleanupHints[key][locale]}
      {batch && !!(mask&2) && <div>{t("allKeys")}</div>}
      {batch && !!(mask&16) && <div>{cleanupHints.resetTransforms[locale]}</div>}
      {!!(mask&5) && <div className="cleanup-warning">{t("warning")}</div>}
    </div>
  </AppDialog>;
}
