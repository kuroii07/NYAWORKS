import {useState} from "react";
import {FlipHorizontal,FlipVertical,CopySimple,ArrowsLeftRight,Target} from "@phosphor-icons/react";
import {validMirrorOffset,type LayerToolOptions,type LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionCopy,selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import {mirrorCopy} from "../i18n/layerTools";
import {AppDialog} from "./AppDialog";

type Props={review:Extract<LayerToolReview,{key:"mirrorLayers"}>;pending:boolean;onClose:()=>void;onApply:(options:LayerToolOptions)=>void};
export function LayerMirrorDialog({review,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof mirrorCopy)=>mirrorCopy[key][locale];
  const [axis,setAxis]=useState<"x"|"y">("x");
  const [linked,setLinked]=useState(false);
  const [reference,setReference]=useState(-1);
  const [input,setInput]=useState("0");
  const offset=Number(input);
  const valid=/^[+-]?(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input) && validMirrorOffset(offset);
  const delta=Number((offset*2).toFixed(2));
  const n=review.rows.length-(reference<0?0:1);
  function submit() {
    if(pending||n<1||!valid)return;
    onApply({mirror:"create",token:review.token,axis,linked,reference,...(offset?{offset}:{})});
  }
  const axes=[
    {id:"x" as const,icon:FlipHorizontal,label:t("x")},
    {id:"y" as const,icon:FlipVertical,label:t("y")}
  ];
  const modes=[
    {id:false,icon:CopySimple,label:t("copy")},
    {id:true,icon:ArrowsLeftRight,label:t("linked")}
  ];
  const refs=[{id:-1,label:t("center")},...review.rows.map((row,i)=>({id:i,label:row.index+"  "+row.name}))];
  return <AppDialog className="layer-options layer-mirror" title={t("settings")} onClose={onClose}
    primaryAction={{label:t("create").replace("{n}",String(n)),onClick:submit,disabled:pending||n<1||!valid}}
    secondaryAction={{label:selectionCopy.cancel[locale],onClick:onClose,disabled:pending}}>
    <div className="layer-options__context"><span title={review.compName}>{review.compName}</span>
      <strong>{layerPageCopy.selected[locale].replace("{n}",String(review.rows.length))}</strong></div>
    <div className="layer-mirror__group" role="group" aria-label={t("x")+" / "+t("y")}>
      {axes.map(({id,icon:Icon,label})=><button type="button" key={id} aria-pressed={axis===id} onClick={()=>setAxis(id)}>
        <Icon aria-hidden="true"/>{label}</button>)}
    </div>
    <div className="layer-mirror__group" role="group" aria-label={t("copy")+" / "+t("linked")}>
      {modes.map(({id,icon:Icon,label})=><button type="button" key={String(id)} aria-pressed={linked===id} onClick={()=>setLinked(id)}>
        <Icon aria-hidden="true"/>{label}</button>)}
    </div>
    <div className="layer-mirror__reference"><span><Target aria-hidden="true"/>{t("reference")}</span>
      <div className="layer-options__rows">
        {refs.map(item=><button type="button" key={item.id} aria-pressed={reference===item.id}
          title={item.label} onClick={()=>setReference(item.id)}><span>{item.label}</span></button>)}
      </div>
    </div>
    <p className="layer-options__note">{reference<0?t("choose"):t("skip")}</p>
    <div className="layer-mirror__offset">
      <label>{t("offset")} ({axis.toUpperCase()} · px)
        <input value={input} aria-invalid={!valid} onChange={e=>setInput(e.target.value)} />
      </label>
      <button type="button" onClick={()=>setInput("0")}>{t("reset")}</button>
    </div>
    {valid ? <div className="layer-mirror__delta" aria-live="polite">
      <span>{t("shift")}</span>
      <strong>{delta===0?"":axis==="x"?(delta>0?"→ ":"← "):(delta>0?"↓ ":"↑ ")}{Math.abs(delta)} px</strong>
    </div> : <div className="layer-options__note" role="alert">{t("invalidOffset")}</div>}
    <p className="layer-options__note">{linked?t("live"):t("still")}</p>
  </AppDialog>;
}
