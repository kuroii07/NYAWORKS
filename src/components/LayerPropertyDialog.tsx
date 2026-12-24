import {useState} from "react";
import {CheckSquare, Square} from "@phosphor-icons/react";
import type {PropertyDialogKey} from "../actions/definitions/layerTools";
import type {LayerToolOptions, LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {layerToolLabels, propertyCopy} from "../i18n/layerTools";
import {selectionCopy, selectionLocale} from "../i18n/selection";
import {AppDialog} from "./AppDialog";

type Props = {
  review: Extract<LayerToolReview,{key:PropertyDialogKey}>;
  pending: boolean;
  onClose: ()=>void;
  onApply: (options:LayerToolOptions)=>void;
};

// Bits match the host's transform order. Start with position, scale and rotation.
const lastMask:Record<PropertyDialogKey,number>={copyProperties:14,resetProperties:28,swapProperties:2,unlinkProperties:31};
function formatValue(v:number|number[],i:number) {
  const unit=[" px"," px","%","°","%"][i];
  return (Array.isArray(v)?v:[v]).map(n=>Number(n.toFixed(2))).join(", ")+unit;
}

export function LayerPropertyDialog({review,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const {key,rows,values,selectedMask,token}=review;
  const swap=key==="swapProperties";
  const unlink=key==="unlinkProperties";
  const action=key==="copyProperties" ? propertyCopy.copy : propertyCopy.actions[key];
  const layerCount=(n:number)=>propertyCopy.layers[locale].replace("{n}",String(n));
  const available=values.reduce<number>((mask,v,i)=>v===null ? mask : mask | (1<<i),0);
  const [mask,setMask]=useState((selectedMask & available) || (lastMask[key] & available) || (key==="copyProperties" ? available : 0));
  const source=rows.map(row=>"#"+row.index+" "+row.name).join(swap?" ↔ ":" · ");
  return <AppDialog className="layer-options layer-properties" title={layerToolLabels[key][locale]}
    onClose={onClose} secondaryAction={{label:selectionCopy.cancel[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:action[locale]+" ("+values.filter((_,i)=>mask & (1<<i)).length+")",
      disabled:pending || !mask,onClick:()=>{lastMask[key]=mask;onApply({token,propertyMask:mask});}}}>
    <div className="layer-options__context">
      {swap ? <div className="property-pair">{rows.map(row=><span key={row.index} title={row.name}>#{row.index} {row.name}</span>)}</div>
        : <span title={source}>{rows.length===1?source:layerCount(rows.length)}</span>}
      <button type="button" disabled={pending} onClick={()=>setMask(mask===available?0:available)}>
        {(mask===available?propertyCopy.clear:propertyCopy.all)[locale]}
      </button>
    </div>
    <div className="layer-options__rows">
      {values.map((v,i)=>{
        const selected=!!(mask & (1<<i));
        const Icon=selected ? CheckSquare : Square;
        const other=review.other?.[i];
        const mixed=!!((review.mixedMask ?? 0) & (1<<i));
        const value=v===null ? (unlink ? propertyCopy.noLink : propertyCopy.unavailable)[locale]
          : swap && other!=null ? formatValue(v,i)+" ↔ "+formatValue(other,i)
          : unlink && rows.length>1 ? layerCount(review.counts![i])
          : mixed ? propertyCopy.mixed[locale] : formatValue(v,i);
        const label=propertyCopy.fields[i][locale];
        return <button type="button" key={i} aria-pressed={selected} disabled={pending || v===null}
          title={label+" · "+value} onClick={()=>setMask(mask ^ (1<<i))}>
          <Icon aria-hidden="true"/><span>{label}</span><output className={swap && v!==null?"property-pair":undefined}>{swap && v!==null && other!=null ? <>
            <span>{formatValue(v,i)}</span><span>{formatValue(other,i)}</span>
          </> : value}</output>
        </button>;
      })}
    </div>
    {key!=="copyProperties" && <div className="layer-options__note">{propertyCopy.notes[key][locale]}</div>}
  </AppDialog>;
}
