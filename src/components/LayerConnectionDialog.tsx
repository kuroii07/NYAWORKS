import {useState} from "react";
import {Graph, Polygon, ShareNetwork, LineSegment, LineSegments, BezierCurve} from "@phosphor-icons/react";
import {connectionModes,connectionPaths,connectionDefaults,validSize,validStroke,
  type LayerToolOptions,type LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionCopy,selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import {connectionCopy} from "../i18n/layerTools";
import {AppDialog} from "./AppDialog";

const icons={chain:LineSegments,radial:ShareNetwork,loop:Polygon,line:LineSegment,elbow:Graph,curve:BezierCurve};
type Props={
  review:Extract<LayerToolReview,{key:"connectLayers"}>;
  pending:boolean;
  onClose:()=>void;
  onApply:(options:LayerToolOptions)=>void;
};
export function LayerConnectionDialog({review,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof connectionCopy)=>connectionCopy[key][locale];
  const [mode,setMode]=useState<typeof connectionModes[number]>("chain");
  const [path,setPath]=useState<typeof connectionPaths[number]>("line");
  const [center,setCenter]=useState(0);
  const [color,setColor]=useState(connectionDefaults.color);
  const [width,setWidth]=useState(String(connectionDefaults.width));
  const [dashed,setDashed]=useState(false);
  const [dash,setDash]=useState(String(connectionDefaults.dash));
  const [gap,setGap]=useState(String(connectionDefaults.gap));
  const n=review.rows.length;
  const stroke=color.startsWith("#")?color:"#"+color;
  const size=(s:string)=>/^(?:\d+\.?\d*|\.\d+)$/.test(s)?Number(s):NaN;
  const valid=validStroke(stroke) && validSize(size(width)) &&
    (!dashed || (validSize(size(dash)) && validSize(size(gap))));
  function field(key:"width"|"dash"|"gap",value:string,set:(s:string)=>void) {
    return <label>{t(key)}<input inputMode="decimal" value={value} aria-invalid={!validSize(size(value))}
      onChange={e=>set(e.target.value.replace(",","."))}/></label>;
  }
  function submit() {
    if (!valid || pending || (mode==="loop" && n<3)) return;
    onApply({connection:"create",token:review.token,mode,path,center:mode==="radial"?center:0,
      color:stroke,width:size(width),dash:dashed?size(dash):0,gap:dashed?size(gap):0});
  }
  return <AppDialog className="layer-options layer-connect" title={t("settings")} onClose={onClose}
    primaryAction={{label:t("create").replace("{n}",String(mode==="loop"?n:n-1)),onClick:submit,disabled:pending || !valid}}
    secondaryAction={{label:selectionCopy.cancel[locale],onClick:onClose,disabled:pending}}>
    <div className="layer-options__context"><span title={review.compName}>{review.compName}</span>
      <strong>{layerPageCopy.selected[locale].replace("{n}",String(n))}</strong></div>
    <div className="layer-connect__choices">
      {connectionModes.map(m=>{
        const Icon=icons[m],unavailable=m==="loop" && n<3;
        return <button type="button" key={m} disabled={unavailable} title={unavailable?t("loopMin"):undefined}
          aria-pressed={mode===m} onClick={()=>setMode(m)}><Icon aria-hidden="true"/>{t(m)}</button>;
      })}
    </div>
    {mode==="radial" && <div className="layer-connect__center">
      <div className="layer-options__note">{t("center")}</div>
      <div className="layer-options__rows">{review.rows.map((row,i)=>
        <button type="button" key={row.index} aria-pressed={center===i} onClick={()=>setCenter(i)} title={row.name}>
          <small>{row.index}</small><span>{row.name}</span>
        </button>)}</div>
    </div>}
    <div className="layer-connect__choices">
      {connectionPaths.map(p=>{
        const Icon=icons[p];
        return <button type="button" key={p} aria-pressed={path===p} onClick={()=>setPath(p)}>
          {p==="elbow"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M4 18H12V6H20"/><circle cx="3" cy="18" r="1.5"/><circle cx="21" cy="6" r="1.5"/>
          </svg>:<Icon aria-hidden="true"/>}{t(p)}
        </button>;
      })}
    </div>
    <div className="layer-connect__fields">
      <div><span>{t("color")}</span><div className="layer-connect__color">
        <input aria-label={t("color")} type="color" value={validStroke(stroke)?stroke:connectionDefaults.color}
          onChange={e=>setColor(e.target.value.toUpperCase())}/>
        <input aria-label={t("color")+" HEX"} value={color} maxLength={7} spellCheck={false}
          aria-invalid={!validStroke(stroke)} onChange={e=>setColor(e.target.value)}/>
      </div></div>
      {field("width",width,setWidth)}
    </div>
    <label className="layer-connect__dash"><input type="checkbox" checked={dashed}
      onChange={e=>setDashed(e.target.checked)}/>{t("dashed")}</label>
    {dashed && <div className="layer-connect__fields">{field("dash",dash,setDash)}{field("gap",gap,setGap)}</div>}
    {!valid && <div className="layer-options__note" role="alert">{t("invalid")}</div>}
  </AppDialog>;
}
