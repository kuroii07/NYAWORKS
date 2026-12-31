import {FilmStrip} from "@phosphor-icons/react";
import type {CompRequest,TrimReview} from "../actions/compositions";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compLabels,compText} from "../i18n/compositions";
import {keyframeText} from "../i18n/layerTools";
import {AppDialog} from "./AppDialog";
import {useCompositionSelection} from "./useCompositionSelection";

type Props={review:TrimReview;pending:boolean;close:()=>void;run:(request?:CompRequest)=>void};
export function TrimDialog({review:r,pending,close,run}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(k:keyof typeof compText)=>compText[k][locale];
  useCompositionSelection(r.tool,r.selection,pending,()=>run());
  const same=!("blocked" in r) && !r.start && r.end===r.total;
  const sec=(frames:number)=>+(frames*("frame" in r?r.frame:0)).toFixed(4)+" s";
  return <AppDialog className="layer-options comp-options trim-dialog" title={compLabels[r.tool][locale]} onClose={close}
    secondaryAction={{label:keyframeText.close[locale],onClick:close,disabled:pending}}
    primaryAction={{label:same?t("same"):keyframeText.apply[locale],disabled:pending||same||"blocked" in r,
      onClick:()=>{if("token" in r)run({op:"trim",token:r.token});}}}>
    {"blocked" in r?<div role="status">{t(r.blocked)}</div>:<>
      <div className="cu-source"><FilmStrip size={16}/><b>{r.name}</b><span>{+(1/r.frame).toFixed(3)} fps</span></div>
      <section className="trim-range">
        <div>{t("trimOriginal")}<span>{sec(r.total)}</span></div>
        <div className="trim-track" aria-hidden="true"><i style={{left:100*r.start/Math.max(r.total,r.end)+"%",width:100*(r.end-r.start)/Math.max(r.total,r.end)+"%"}}/></div>
        <div>{t("keepSpan")}<span>{sec(r.start)} – {sec(r.end)}</span></div>
        <div>{t("trimResult")}<b>{sec(r.end-r.start)} · {r.end-r.start} {t("frames")}</b></div>
      </section>
      {r.removed>0&&<div className="comp-warning">{t("trimMarkers")} · {r.removed}</div>}
      {r.parents>0&&<div className="comp-warning">{t("trimParents")} · {r.parents}</div>}
      {!same&&<small>{t(r.start?"trimShift":"trimEnd")}</small>}
      <div className="trim-summary">{t(r.tool==="endToLayers"?"affected":"trimAffected")} · {r.affected.length}</div>
      <div className="trim-list">{r.affected.map(l=><div key={l.index}><span>#{l.index}　{l.name}</span><small>{t(l.outside?"trimHidden":"trimPartial")}</small></div>)}</div>
    </>}
  </AppDialog>;
}
