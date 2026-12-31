import {useState} from "react";
import {ArrowClockwise,ArrowSquareOut,FilmStrip,Lock,Stack} from "@phosphor-icons/react";
import type {CompRequest,UsageReview} from "../actions/compositions";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compLabels,compText} from "../i18n/compositions";
import {keyframeText} from "../i18n/layerTools";
import {cropText} from "../autoCrop/copy";
import {AppDialog} from "./AppDialog";
import {useCompositionSelection} from "./useCompositionSelection";

type Props={pending:boolean;close:()=>void};
export function UsageDialog({review,pending,close,run}:Props & {review:UsageReview;run:(request?:CompRequest)=>void}){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof compText)=>compText[key][locale];
  const [filter,setFilter]=useState("");
  const match=(name:string)=>name.toLowerCase().includes(filter.trim().toLowerCase());
  useCompositionSelection("compUsage",review.selection,pending,()=>run());
  const rows=review.rows.map(row=>match(row.name)?row:{...row,options:row.options.filter(p=>match(p.name)||match(p.layer))})
    .filter(row=>row.options.length||match(row.name));
  const count=rows.reduce((n,r)=>n+r.options.length,0);
  return <AppDialog className="layer-options comp-options cu-dialog" title={compLabels.compUsage[locale]} onClose={close}
    headerAction={<button title={cropText.refresh[locale]} aria-label={cropText.refresh[locale]} disabled={pending} onClick={()=>run()}><ArrowClockwise size={16}/></button>}
    primaryAction={{label:keyframeText.close[locale],onClick:close,disabled:pending}}>
    <div className="cu-total"><span>{t("direct")} · {count}</span>{review.skipped>0&&<small>{t("skipped")} · {review.skipped}</small>}</div>
    <input type="search" aria-label={t("filterUses")} placeholder={t("filterUses")} value={filter} onChange={e=>setFilter(e.target.value)}/>
    <div className="cu-results">
      {!rows.length && <div role="status">{t(review.rows.length?"noMatches":"projectSelection")}</div>}
      {rows.map(row=><section key={row.id}>
        <div className="cu-source"><FilmStrip size={16}/><b>{row.name}</b><span>{row.options.length}</span></div>
        {!row.options.length && <small>{t("unused")}</small>}
        {row.options.map(p=><button key={p.parentId+"-"+p.layerId} disabled={pending}
          onClick={()=>run({op:"visit",selection:review.selection,childId:row.id,parentId:p.parentId,layerId:p.layerId,index:p.index})}>
          <Stack size={15}/><span><strong>{p.name}</strong><small>#{p.index}　{p.layer}</small></span>
          {p.locked?<Lock size={15} aria-label={t("lockLabel")}/>:<ArrowSquareOut size={15}/>}
        </button>)}
      </section>)}
    </div>
  </AppDialog>;
}

export function PaddingDialog({pending,close,apply}:Props & {apply:(before:number,after:number)=>void}){
  const locale=selectionLocale(useLanguage().languageId);
  const [pads,setPads]=useState(["0","0"]);
  const valid=pads.every(v=>/^\d{1,4}$/.test(v));
  return <AppDialog className="layer-options comp-options" title={compLabels.workFromKeys[locale]} onClose={close}
    secondaryAction={{label:keyframeText.close[locale],onClick:close,disabled:pending}}
    primaryAction={{label:keyframeText.apply[locale],onClick:()=>apply(Number(pads[0]),Number(pads[1])),disabled:pending||!valid}}>
    {(["beforeKeys","afterKeys"] as const).map((key,i)=><label key={key} className="cu-pad">{compText[key][locale]}
      <input type="number" min={0} max={9999} step={1} value={pads[i]} onFocus={e=>e.target.select()}
        onChange={e=>setPads(pads.map((v,j)=>i===j?e.target.value:v))}/>{compText.frames[locale]}
    </label>)}
    <small>{compText.includeLast[locale]}</small>
  </AppDialog>;
}
