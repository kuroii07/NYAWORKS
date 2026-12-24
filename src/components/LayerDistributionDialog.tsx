import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {ArrowsHorizontal, ArrowsVertical, CornersOut, Crosshair, LockSimple, ArrowLineUp, X} from "@phosphor-icons/react";
import type {LayerToolOptions, LayerToolReview} from "../actions/layerTools";
import {distributionCopy, layoutCopy, layerToolCopy, layerToolLabels} from "../i18n/layerTools";
import {selectionCopy, selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import {useLanguage} from "../i18n/LanguageProvider";

type Props = {
  review: Extract<LayerToolReview,{key:"distributeLayers"|"gridLayers"|"radialLayers"}>;
  pending: boolean;
  onClose: ()=>void;
  onApply: (options:LayerToolOptions)=>void;
};

let savedGap="40";

export function LayerDistributionDialog({review,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof distributionCopy)=>distributionCopy[key][locale];
  const [spacing,setSpacing]=useState(savedGap);
  const text=spacing.trim().replace(",",".");
  const gap=Number(text);
  const valid=/^-?(?:\d+\.?\d*|\.\d+)$/.test(text) && Math.abs(gap)<=10000;
  const pair=review.rows.length===2;
  const focusInput=pair || review.key!=="distributeLayers";
  const panel=useRef<HTMLElement>(null);
  const close=useRef(onClose);
  close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape") close.current();};
    document.addEventListener("keydown",escape);
    panel.current?.querySelector<HTMLElement>(focusInput?"input":".distribution-buttons button")?.focus();
    return ()=>{
      document.removeEventListener("keydown",escape);
      previous?.focus();
    };
  },[focusInput]);

  function actions(mode:"equal"|"fixed") {
    const fixed=mode==="fixed";
    return <div className="distribution-buttons" role="group" aria-label={t(mode)}>
      {(["horizontal","vertical"] as const).map(direction=>{
        const horizontal=direction==="horizontal";
        const Icon=horizontal ? ArrowsHorizontal : ArrowsVertical;
        return <button key={direction} type="button" disabled={pending || (fixed?!valid:pair)}
          onClick={()=>{
            if (fixed) savedGap=text;
            onApply({distribution:"apply",token:review.token,axis:horizontal?"x":"y",mode,spacing:fixed?gap:0});
          }}>
          <Icon aria-hidden="true"/>{t(direction)}
        </button>;
      })}
    </div>;
  }
  return createPortal(<div className="app-dialog-layer" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="app-dialog layer-options layer-distribution" role="dialog" aria-modal="true"
      aria-label={layerToolLabels[review.key][locale]} ref={panel}>
      <div className="app-dialog__header">
        <h2>{layerToolLabels[review.key][locale]}</h2>
        <strong>{layerPageCopy.selected[locale].replace("{n}",String(review.rows.length))}</strong>
        <button type="button" aria-label={selectionCopy.cancel[locale]} onClick={onClose} disabled={pending}><X/></button>
      </div>
      <div className="app-dialog__content">
        {review.key!=="distributeLayers" ?
          <LayoutFields mode={review.key} count={review.rows.length} token={review.token} pending={pending} onApply={onApply}/> :
        <>
        <div>
          <b>{t("equal")}</b>
          <p>{pair?layerToolCopy.distributionMulti[locale]:t("equalHint")}</p>
          {actions("equal")}
        </div>
        <div>
          <label><b>{t("fixed")}</b>
            <input type="text" inputMode="decimal" aria-label={t("spacing")} value={spacing} disabled={pending}
              aria-invalid={!valid} onFocus={e=>e.target.select()} onChange={e=>setSpacing(e.target.value)}/>px
          </label>
          <p role={valid?undefined:"alert"}>{valid?t("fixedHint"):t("invalid")}</p>
          {actions("fixed")}
        </div>
        </>}
      </div>
    </section>
  </div>,document.body);
}

type Mode="gridLayers"|"radialLayers";
const saved:Partial<Record<Mode,string[]>>={};
function LayoutFields({mode,count,token,pending,onApply}:Pick<Props,"pending"|"onApply"> & {
  mode:Mode; count:number; token:string
}) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof layoutCopy)=>layoutCopy[key][locale];
  const grid=mode==="gridLayers";
  const fields=grid ? ["columns","gapX","gapY"] as const : ["radius","start","sweep"] as const;
  const [values,setValues]=useState(()=>{
    const initial=saved[mode];
    if (!grid) return initial ?? ["200","0","360"];
    return [String(initial ? Math.min(count,Number(initial[0])) : Math.ceil(Math.sqrt(count))),initial?.[1]??"20",initial?.[2]??"20"];
  });
  const [a,b,c]=values.map(value=>{
    const text=value.trim().replace(",",".");
    return /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : NaN;
  });
  const valid=grid ? [Number.isInteger(a) && a>=1 && a<=count,Math.abs(b)<=10000,Math.abs(c)<=10000]
    : [a>0 && a<=100000,Math.abs(b)<=360,Math.abs(c)<=360 && c!==0];
  const ready=valid.every(Boolean);
  const actions=grid ? [["first",LockSimple],["center",Crosshair]] as const : [["keep",ArrowLineUp],["outward",CornersOut]] as const;
  function run(second:boolean) {
    saved[mode]=[a,b,c].map(String);
    onApply(grid ? {arrange:"gridLayers",token,columns:a,gapX:b,gapY:c,center:second}
      : {arrange:"radialLayers",token,radius:a,start:b,sweep:c,outward:second});
  }
  return <section className="layout-fields">
    {fields.map((field,i)=><label key={field}>
      <span>{t(field)}</span>
      <input type="text" inputMode={field==="columns"?"numeric":"decimal"} value={values[i]}
        aria-label={t(field)} aria-invalid={!valid[i]} disabled={pending} onFocus={e=>e.target.select()}
        onChange={e=>setValues(values.map((v,j)=>i===j?e.target.value:v))}/>
      <small>{field==="columns"?"":field==="start"||field==="sweep"?"°":"px"}</small>
    </label>)}
    <p role={ready?undefined:"alert"}>{ready?t(grid?"gridHint":"radialHint"):t(grid?"gridError":"radialError").replace("{n}",String(count))}</p>
    <div className="distribution-buttons">
      {actions.map(([key,Icon],i)=><button key={key} type="button" disabled={!ready||pending} onClick={()=>run(i===1)}>
        <Icon aria-hidden="true"/>{t(key)}
      </button>)}
    </div>
  </section>;
}
