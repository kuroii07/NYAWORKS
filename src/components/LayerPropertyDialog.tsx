import {useState} from "react";
import {CheckSquare, Square} from "@phosphor-icons/react";
import type {LayerToolOptions, LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {layerToolLabels, propertyCopy} from "../i18n/layerTools";
import {selectionCopy, selectionLocale} from "../i18n/selection";
import {AppDialog} from "./AppDialog";

type Props = {
  review: Extract<LayerToolReview,{key:"copyProperties"}>;
  pending: boolean;
  onClose: ()=>void;
  onApply: (options:LayerToolOptions)=>void;
};

// Bits match the host's transform order. Start with position, scale and rotation.
let lastMask=14;

export function LayerPropertyDialog({review,pending,onClose,onApply}:Props) {
  const locale=selectionLocale(useLanguage().languageId);
  const {rows,values,selectedMask,token}=review;
  const available=values.reduce<number>((mask,v,i)=>v===null ? mask : mask | (1<<i),0);
  const [mask,setMask]=useState((selectedMask & available) || (lastMask & available) || available);
  const source="#"+rows[0].index+"  "+rows[0].name;
  return <AppDialog className="layer-options layer-properties" title={layerToolLabels.copyProperties[locale]}
    onClose={onClose} secondaryAction={{label:selectionCopy.cancel[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:propertyCopy.copy[locale]+" ("+values.filter((_,i)=>mask & (1<<i)).length+")",
      disabled:pending || !mask,onClick:()=>{lastMask=mask;onApply({token,propertyMask:mask});}}}>
    <div className="layer-options__context">
      <span title={source}>{source}</span>
      <button type="button" disabled={pending} onClick={()=>setMask(mask===available?0:available)}>
        {(mask===available?propertyCopy.clear:propertyCopy.all)[locale]}
      </button>
    </div>
    <div className="layer-options__rows">
      {values.map((v,i)=>{
        const selected=!!(mask & (1<<i));
        const Icon=selected ? CheckSquare : Square;
        const unit=[" px"," px","%","°","%"][i];
        const value=v===null ? propertyCopy.unavailable[locale]
          : (Array.isArray(v)?v:[v]).map(n=>Number(n.toFixed(2))).join(", ")+unit;
        const label=propertyCopy.fields[i][locale];
        return <button type="button" key={i} aria-pressed={selected} disabled={pending || v===null}
          title={label+" · "+value} onClick={()=>setMask(mask ^ (1<<i))}>
          <Icon aria-hidden="true"/><span>{label}</span><output>{value}</output>
        </button>;
      })}
    </div>
  </AppDialog>;
}
