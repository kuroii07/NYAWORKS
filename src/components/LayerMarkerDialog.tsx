import {useState} from "react";
import type {LayerToolOptions, LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionCopy,selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import {layerToolCopy,markerCopy} from "../i18n/layerTools";
import {AppDialog} from "./AppDialog";

const modes=["interval","in","out","copy"] as const;
type Props={
  review:Extract<LayerToolReview,{key:"addMarker"}>;
  colors:string[];
  pending:boolean;
  onClose:()=>void;
  onApply:(opts:LayerToolOptions)=>void;
};

export function LayerMarkerDialog({review,colors,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof markerCopy)=>markerCopy[key][locale];
  const edit=review.mode==="edit";
  const [batch,setBatch]=useState<typeof modes[number]>("interval");
  const [comment,setComment]=useState<string|null>(edit ? null : "");
  const [duration,setDuration]=useState<string|null>(edit ? null : "0");
  const [label,setLabel]=useState(edit ? -1 : 0);
  const [spacing,setSpacing]=useState("10");
  const [amount,setAmount]=useState("3");
  const [relative,setRelative]=useState(false);
  const [numbered,setNumbered]=useState(false);
  const [start,setStart]=useState("01");
  const mode=edit?"edit":batch;
  const interval=mode==="interval",copy=mode==="copy";
  const current=review.common;
  const visibleLabel=label<0 ? current.label : label;
  const labels=[t("interval"),layerToolCopy.inPoint[locale],layerToolCopy.outPoint[locale],t("copy")];
  const hint=edit?t("editHint"):interval?t("intervalHint"):copy?t(relative?"relativeHint":"copyHint"):mode==="in"?t("inHint"):t("outHint");
  const whole=(s:string)=>/^\d+$/.test(s) && Number.isSafeInteger(Number(s));
  const step=interval?Number(spacing):1,count=interval?Number(amount):1;
  const badDuration=!copy && duration!==null && !whole(duration);
  const badInterval=interval && (!whole(spacing) || !whole(amount) || step<1 || count<1);
  const numbering=interval && numbered;
  const badStart=numbering && !/^\d{1,6}$/.test(start);
  const sample=(n:number)=>comment+String(Number(start)+n).padStart(start.length,"0");
  const total=copy ? review.sourceCount*(review.rows.length-1) : count*review.rows.length;
  const warning=copy && review.rows.length<2 ? layerToolCopy.multi[locale] :
    copy && !review.sourceCount ? layerToolCopy.noSourceMarkers[locale] :
    badStart ? t("startError") : badDuration || badInterval ? t("invalid") : total>5000 ? layerToolCopy.markerLimit[locale] : "";
  function submit() {
    if (pending || warning) return;
    onApply({marker:"apply",mode:copy && relative?"copyIn":mode,token:review.token,step,count,
      ...(numbering?{numberStart:start}:{}),
      label:copy?0:label,comment:copy?"":comment,frames:copy?0:duration===null?-1:Number(duration)});
  }
  return <AppDialog className="layer-options layer-markers" title={t(review.mode)} onClose={onClose}
    primaryAction={{label:layerToolCopy.apply[locale],onClick:submit,disabled:pending || !!warning}}
    secondaryAction={{label:selectionCopy.cancel[locale],onClick:onClose,disabled:pending}}>
    <div className="layer-options__context"><span title={review.compName}>{review.compName}</span>
      <strong>{layerPageCopy.selected[locale].replace("{n}",String(review.rows.length))}</strong>
    </div>
    {!edit && <div className="layer-markers__modes">
      {modes.map((m,i)=><button type="button" key={m} aria-pressed={batch===m} onClick={()=>setBatch(m)}>{labels[i]}</button>)}
    </div>}
    {copy && <div className="layer-options__choices layer-markers__alignment">
      <button type="button" aria-pressed={!relative} onClick={()=>setRelative(false)}>{t("absolute")}</button>
      <button type="button" aria-pressed={relative} onClick={()=>setRelative(true)}>{t("relative")}</button>
    </div>}
    <div className="layer-options__note">{hint}</div>
    {interval && <div className="layer-markers__fields">
      <label>{t("step")}<input inputMode="numeric" value={spacing} onChange={e=>setSpacing(e.target.value)}/></label>
      <label>{t("count")}<input inputMode="numeric" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
    </div>}
    {copy ? <div className="layer-options__context">
      <span title={review.rows[0].name}>#{review.rows[0].index} · {review.rows[0].name}</span>
      <strong>{review.sourceCount} × {review.rows.length-1}</strong>
    </div> : <>
      <div className="layer-markers__fields">
        <label>{t(numbering?"prefix":"comment")}<input value={comment ?? current.comment ?? ""} placeholder={edit && current.comment===null?t("mixed"):""}
          onChange={e=>setComment(e.target.value==="" && edit && current.comment===null?null:e.target.value)}/></label>
        <label>{t("duration")}<input inputMode="numeric" value={duration ?? current.frames ?? ""} placeholder={t("keep")}
          onChange={e=>setDuration(edit && e.target.value==="" && current.frames===null?null:e.target.value)}/></label>
      </div>
      {interval && <div className="layer-markers__fields layer-markers__number">
        <button type="button" aria-pressed={numbered} onClick={()=>setNumbered(!numbered)}>{t("number")}</button>
        <label>{t("start")}<input inputMode="numeric" disabled={!numbered} aria-invalid={badStart}
          value={start} onChange={e=>setStart(e.target.value)}/></label>
      </div>}
      {numbering && !warning && <div className="layer-options__context layer-markers__sample" aria-live="polite">
        <span title={sample(0)}>{sample(0)}</span>
        {count>1 && <><b>→</b><span title={sample(count-1)}>{sample(count-1)}</span></>}
      </div>}
      <div className="layer-markers__palette" role="group" aria-label={layerToolCopy.byLabel[locale]}>
        {colors.map((color,i)=><button key={i} type="button" aria-pressed={visibleLabel===i+1}
          title={layerToolCopy.byLabel[locale]+" "+(i+1)} aria-label={layerToolCopy.byLabel[locale]+" "+(i+1)}
          onClick={()=>setLabel(i+1)}><i style={{backgroundColor:color}}/></button>)}
        <button type="button" aria-pressed={visibleLabel===0} onClick={()=>setLabel(0)}>{layerToolCopy.none[locale]}</button>
        {edit && <button type="button" aria-pressed={label===-1 && current.label===null} onClick={()=>setLabel(-1)}>{t("keep")}</button>}
      </div>
    </>}
    {warning && <div role="alert" className="layer-options__note">{warning}</div>}
  </AppDialog>;
}
