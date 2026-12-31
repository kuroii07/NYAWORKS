import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { LayerToolOptions, LayerToolReview } from "../actions/layerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { layerToolCopy, layerToolLabels, offsetCopy } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import { offsetPlan } from "../layers/offset";
import "./layerOffset.css";

const tools = ["alignIn","alignOut","down","up","sequence","random"] as const;
type Tool = typeof tools[number];
const tracks: Record<Tool, [number,number][]> = {
  alignIn:[[5,18],[5,13],[5,21]], alignOut:[[6,19],[11,19],[3,19]],
  down:[[2,12],[7,17],[12,22]], up:[[12,22],[7,17],[2,12]],
  sequence:[[1,7],[8,15],[16,23]], random:[[10,21],[2,12],[7,15]]
};

export function OffsetIcon({tool}:{tool:Tool}) {
  return <svg viewBox="0 0 24 20" width="21" height="18" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
    {tracks[tool].map(([x1,x2],i)=><path key={i} d={`M${x1} ${4+i*6}H${x2}`} strokeWidth="2.4"/>)}
    {tool==="alignIn" && <path d="M2 1v18" strokeWidth="1.5"/>}
    {tool==="alignOut" && <path d="M22 1v18" strokeWidth="1.5"/>}
  </svg>;
}

// Remember the last valid values while the panel is open.
let savedAmount="1", savedStride="1";

type Props = {
  review:Extract<LayerToolReview,{key:"offset"}>;
  pending:boolean;
  trigger?:DOMRect;
  onClose:()=>void;
  onRun:(options:LayerToolOptions)=>void;
};

export function LayerOffsetDialog({review,pending,trigger,onClose,onRun}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof offsetCopy)=>offsetCopy[key][locale];
  const [amount,setAmount]=useState(savedAmount);
  const [stride,setStride]=useState(savedStride);
  const amountOK=/^-?\d{1,5}$/.test(amount);
  const strideOK=/^\d{1,5}$/.test(stride) && +stride>0;
  const amountRef=useRef<HTMLInputElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const close=useRef(onClose);
  close.current=onClose;

  useLayoutEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const place=()=>{
      const el=panel.current;
      if (!el || !trigger) return;
      const height=el.offsetHeight;
      const y=trigger.bottom+6+height<=window.innerHeight-8 ? trigger.bottom+6 : trigger.top-6-height;
      el.style.top=Math.max(8,Math.min(y,window.innerHeight-height-8))+"px";
    };
    const escape=(event:KeyboardEvent)=>{if(event.key==="Escape") close.current();};
    place();
    amountRef.current?.focus();
    document.addEventListener("keydown",escape);
    window.addEventListener("resize",place);
    return ()=>{
      document.removeEventListener("keydown",escape);
      window.removeEventListener("resize",place);
      previous?.focus();
    };
  },[trigger]);

  function hint(tool:Tool) {
    if(tool==="alignIn" || tool==="alignOut") {
      const end=tool==="alignOut";
      return t(tool)+" · "+t("playhead")+"\nShift · "+t(end?"latest":"earliest")+"\nAlt · "+t(end?"end":"start");
    }
    if(tool==="down" || tool==="up") {
      return t("stagger")+" · "+layerToolCopy[tool==="up"?"last":"first"][locale]+"\nShift · "+t("relative");
    }
    return tool==="sequence" ? t("sequence")+"\n"+t("sequenceHint") : t("random")+" · ±"+t("amount");
  }

  function execute(tool:Tool,event:{shiftKey:boolean;altKey:boolean}) {
    const align=tool==="alignIn" || tool==="alignOut";
    if (pending || (!align && (!amountOK || !strideOK))) return;
    if (amountOK) savedAmount=amount;
    if (strideOK) savedStride=stride;
    const {deltas,playhead}=offsetPlan(review.rows,review.timing,{
      mode:tool==="down" || tool==="up" ? (event.shiftKey?"relative":"stagger") : tool,
      anchor:event.shiftKey?"extreme":event.altKey?"boundary":"playhead",
      amount:align?0:+amount,stride:align?1:+stride,reverse:tool==="up",
      seed:Math.floor(Math.random()*4294967296)
    });
    onRun({token:review.token,deltas,playhead});
  }

  return createPortal(<div className="app-dialog-layer offset-shade" onMouseDown={e=>{if(e.target===e.currentTarget) onClose();}}>
    <div ref={panel} className="offset-popup" data-tooltip-boundary role="dialog" aria-modal="true" aria-label={layerToolLabels.offset[locale]}>
      <div className="offset-fields">
        <label>{t("amount")}<input ref={amountRef} type="text" value={amount} aria-invalid={!amountOK}
          onFocus={e=>e.target.select()} onChange={e=>setAmount(e.target.value)}/></label>
        <label>{t("stride")}<input type="text" value={stride} aria-invalid={!strideOK}
          onFocus={e=>e.target.select()} onChange={e=>setStride(e.target.value)}/></label>
      </div>
      <div className="offset-icons">
        {tools.map(tool=>{
          const align=tool==="alignIn" || tool==="alignOut";
          const invalid=!align && (!amountOK || !strideOK);
          const single=review.rows.length===1 && !align && tool!=="random";
          const help=hint(tool);
          return <button key={tool} type="button" aria-label={help.split("\n")[0]}
            title={invalid?t("invalid"):single?layerToolCopy.multi[locale]:help}
            disabled={pending || invalid || single} onClick={event=>execute(tool,event)}>
            <OffsetIcon tool={tool}/>
          </button>;
        })}
      </div>
    </div>
  </div>,document.body);
}
