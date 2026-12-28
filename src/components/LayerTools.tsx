import { type ReactNode, useEffect, useRef, useState } from "react";
import { useActionService } from "../actions/ActionServiceProvider";
import { getLayerFailureMessage } from "../actions/layerFeedback";
import { isKeyTool, layerToolId, needsDialog, toolGroups, isPropertyDialog } from "../actions/definitions/layerTools";
import { isToolReview, markerShortcut, type LayerToolOptions, type LayerToolReview } from "../actions/layerTools";
import type { ActionResult } from "../actions/types";
import { layerToolIcons } from "../icons/actionIcons";
import { useLanguage } from "../i18n/LanguageProvider";
import { layerPageCopy } from "../i18n/layerPage";
import { distributionCopy, layerToolCopy, layerToolHints, layerToolLabels, markerCopy, type LayerTool } from "../i18n/layerTools";
import { LayerPropertyDialog } from "./LayerPropertyDialog";
import { keyframeText, propertyCopy, propertyErrors } from "../i18n/layerTools";
import { LayerConnectionDialog } from "./LayerConnectionDialog";
import { connectionCopy } from "../i18n/layerTools";
import { mirrorCopy } from "../i18n/layerTools";
import { LayerMirrorDialog } from "./LayerMirrorDialog";
import { LayerMarkerDialog } from "./LayerMarkerDialog";
import { selectionLocale, selectionCopy } from "../i18n/selection";
import { useToast } from "../notifications/ToastProvider";
import { AppDialog } from "./AppDialog";
import { LayerOffsetDialog } from "./LayerOffsetDialog";
import { LayerDistributionDialog } from "./LayerDistributionDialog";
import "./layerTools.css";
import { KeyDialog, type KeyWindow } from "./KeyDialog";

export function useLayerTools(onChanged?:()=>void) {
  const {copy,languageId} = useLanguage();
  const locale = selectionLocale(languageId);
  const {toast} = useToast();
  const service = useActionService();
  const [review,setReview] = useState<LayerToolReview|null>(null);
  const [pending,setPending] = useState(false);
  const busy = useRef(false);
  const offsetTrigger = useRef<DOMRect | undefined>(undefined);

  const [keyWindow,setKeyWindow]=useState<KeyWindow|null>(null);

  function receive(key:LayerTool,result:ActionResult,options?:LayerToolOptions) {
    const op=options && "keys" in options ? options.keys : undefined;
    if(result.success && (key==="copyKeys" || key==="curveKeys")) {
      const data=result.data as {count:number;layers:number;curve?:number[]};
      if(!op || op==="copy" || op==="clear" || op==="read") {
        setKeyWindow({key,count:data.count,layers:data.layers,curve:data.curve});
        return;
      }
    }
    if (result.success && isToolReview(result.data)) {
      setReview(result.data);
      return;
    }
    setReview(null);
    if (!result.success) {
      const code = result.error?.code;
      if (code && Object.prototype.hasOwnProperty.call(propertyErrors,code)) {
        return toast.warning(propertyErrors[code as keyof typeof propertyErrors][locale]+(isKeyTool(key) && result.error?.detail ? " · "+result.error.detail : ""));
      }
      if (code==="mirror2D" || code==="mirrorExpression" || code==="mirrorFailed" ||
          code==="rotationBlocked" || code==="distributionBounds" || code==="distribution2D" || code==="distributionMulti" || code==="distributionExpression" || code==="distributionFailed") return toast.warning(layerToolCopy[code][locale]);
      if (code==="locked") return toast.warning(copy.home.alignmentFeedback.lockedLayer);
      if (code==="connectionAnchor" || code==="connectionFailed" || code==="multi" || code==="stale" || code==="cycle" || code==="matte" ||
          code==="scale" || code==="range" || code==="partial" ||
          code==="noSourceFolder" || code==="multipleFolders" || code==="folderFailed" ||
          code==="sourceFailed" || code==="noDestination" || code==="timeSpan" ||
          code==="sourceRange" || code==="timeWrite" || code==="splitPoint" ||
          code==="markerRange" || code==="markerLimit" || code==="noSourceMarkers") {
        return toast.warning(layerToolCopy[code][locale]);
      }
      return toast.warning(getLayerFailureMessage(result.error,copy.home.layerFeedback));
    }
    const data = result.data as {count?:number;soloMode?:string;soloCount?:number;skipped?:number;currentComp?:boolean;markerMode?:string;linked?:boolean} | undefined;
    const count = data?.count;
    if (isKeyTool(key)) {
      if (!count && (key==="scaleKeys" || key==="spaceKeys" || key==="alignEndKeys")) return toast.info(keyframeText.unchanged[locale]);
      const layers=(result.data as {layers:number}).layers;
      const label=op==="ease" || op==="values" ? keyframeText[op] : layerToolLabels[key];
      return toast.success(label[locale]+" · "+keyframeText.summary[locale]
        .replace("{l}",String(layers)).replace("{n}",String(count)));
    }
    if (key==="mirrorLayers") {
      toast.info((data?.linked?mirrorCopy.liveDone:mirrorCopy.done)[locale].replace("{n}",String(count)));
      onChanged?.();
      return;
    }
    if (typeof count !== "number") return toast.error(copy.home.layerFeedback.hostError);
    if (isPropertyDialog(key) && key!=="copyProperties") {
      toast.info((count ? propertyCopy.done[key] : layerToolCopy.unchanged)[locale].replace("{n}",String(count)));
      if (count) onChanged?.();
      return;
    }
    if (key==="copyProperties" || key==="pasteProperties" || key==="linkProperties") {
      const message=key==="copyProperties" ? propertyCopy.copied :
        !count ? layerToolCopy.unchanged : key==="pasteProperties" ? propertyCopy.pasted : propertyCopy.linked;
      toast.info(message[locale].replace("{n}",String(count)));
      if (count && key!=="copyProperties") onChanged?.();
      return;
    }
    if (key==="connectLayers") {
      toast.info(connectionCopy.done[locale].replace("{n}",String(count)));
      onChanged?.();
      return;
    }
    if (key==="distributeLayers" || key==="gridLayers" || key==="radialLayers") {
      toast.info(!count ? layerToolCopy.unchanged[locale] : distributionCopy.done[locale].replace("{n}",String(count)));
      if (count) onChanged?.();
      return;
    }
    if (key==="addMarker") {
      const removed=data?.markerMode==="remove";
      const message=removed ? (count ? markerCopy.removed : markerCopy.empty) :
        count ? markerCopy.changed : data?.skipped ? markerCopy.skipped : layerToolCopy.unchanged;
      const skipped=!removed && count && data?.skipped ? " · "+markerCopy.skipped[locale].replace("{n}",String(data.skipped)) : "";
      return toast.info(message[locale].replace("{n}",String(count || data?.skipped || 0))+skipped);
    }
    if (key==="locateLayerSource" || key==="openSourceFolder") {
      if (key==="locateLayerSource" && data?.currentComp) {
        return toast.info(count===1 ? layerToolCopy.locatedComp[locale]
          : layerToolCopy.locatedMixed[locale].replace("{n}",String(count-1)));
      }
      const text = key==="locateLayerSource" ? layerToolCopy.located[locale].replace("{n}",String(count))
        : layerToolCopy.opened[locale];
      const skipped = data?.skipped ? " · "+layerToolCopy.skipped[locale].replace("{n}",String(data.skipped)) : "";
      return toast.info(text+skipped);
    }
    if (key==="splitLayer") {
      const skipped=data?.skipped ? " · "+layerToolCopy.skipped[locale].replace("{n}",String(data.skipped)) : "";
      toast.info(layerToolCopy.splitDone[locale].replace("{n}",String(count))+skipped);
      if (count) onChanged?.();
      return;
    }
    const mode = data?.soloMode;
    const message = key==="soloLayers" && (mode==="isolated" || mode==="restored" || mode==="cleared")
      ? layerToolCopy[mode][locale].replace("{n}",String(data?.soloCount))
      : count ? layerToolCopy.changed[locale].replace("{n}",String(count)) : layerToolCopy.unchanged[locale];
    toast.info(layerToolLabels[key][locale]+" · "+message,{duration:1800});
    if (count) onChanged?.();
  }

  async function run(key:LayerTool, options?:LayerToolOptions, byLabel=false) {
    if (busy.current) return;
    busy.current=true;
    setPending(true);
    try {
      receive(key, await service.run(layerToolId(key),options ? {layerTool:options}
        : key==="soloLayers" && byLabel ? {layerModifier:"ctrl"} : undefined),options);
    } catch {
      toast.error(copy.home.layerFeedback.hostError);
    } finally {
      busy.current=false;
      setPending(false);
    }
  }
  const close = ()=>{if (!busy.current) setReview(null);};
  const dialog = keyWindow ? <KeyDialog state={keyWindow} pending={pending} onRun={run}
    onClose={()=>{if(!busy.current)setKeyWindow(null);}}/> : review && (review.key==="distributeLayers" || review.key==="gridLayers" || review.key==="radialLayers"
    ? <LayerDistributionDialog key={review.token} review={review} pending={pending} onClose={close}
        onApply={options=>run(review.key,options)}/>
    : "values" in review
    ? <LayerPropertyDialog key={review.token} review={review} pending={pending} onClose={close}
        onApply={options=>run(review.key,options)}/>
    : review.key==="offset"
    ? <LayerOffsetDialog key={review.token} review={review} pending={pending} trigger={offsetTrigger.current}
        onClose={close} onRun={options=>run("offset",options)}/>
    : review.key==="mirrorLayers"
      ? <LayerMirrorDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("mirrorLayers",options)}/>
    : review.key==="connectLayers"
      ? <LayerConnectionDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("connectLayers",options)}/>
    : review.key==="addMarker"
      ? <LayerMarkerDialog key={review.token} review={review} colors={colors} pending={pending} onClose={close} onApply={options=>run("addMarker",options)}/>
    : review.key==="scaleKeys"
      ? <ScaleKeysDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("scaleKeys",options)}/>
    : review.key==="setDuration"
      ? <DurationDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("setDuration",options)}/>
      : <LayerOptions key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run(review.key,options)} />);
  function activate(key:LayerTool,event:{ctrlKey:boolean;metaKey:boolean;shiftKey?:boolean;altKey?:boolean;currentTarget:HTMLElement}) {
    if (key==="cloneKeys" && event.altKey) return run(key,{keys:"reverseClone"});
    if (key==="offset") offsetTrigger.current=event.currentTarget.getBoundingClientRect();
    if (key==="mirrorLayers" && event.shiftKey) return run(key,{mirror:"settings"});
    if (key==="connectLayers" && event.shiftKey) return run(key,{connection:"settings"});
    const marker=key==="addMarker" && markerShortcut(event);
    if(marker) return run(key,{marker});
    return run(key,undefined,event.ctrlKey || event.metaKey);
  }
  return {run,activate,receive,pending,dialog,mirrorHint:layerToolHints.mirrorLayers?.[locale],connectHint:layerToolHints.connectLayers?.[locale],soloHint:layerToolHints.soloLayers?.[locale],markerHint:layerToolHints.addMarker?.[locale]};
}

export function LayerToolGrid({group,tools,children}:{
  group:keyof typeof toolGroups;
  tools:ReturnType<typeof useLayerTools>;
  children?:ReactNode;
}) {
  const locale=selectionLocale(useLanguage().languageId);
  return <div className="layer-tiles">
          {children}
          {toolGroups[group].map(key=>{
            const Icon=layerToolIcons[key];
            const label=layerToolLabels[key][locale];
            const hint=layerToolHints[key]?.[locale];
            return <button key={key} type="button" data-home-tool={key} className="layer-tile layer-command"
              disabled={tools.pending} aria-haspopup={needsDialog(key) || key==="copyKeys" || key==="curveKeys"?"dialog":undefined}
              title={hint ? label+"\n"+hint : label} onClick={event=>tools.activate(key,event)}>
              <Icon aria-hidden="true"/><span>{label}</span>
            </button>;
          })}
        </div>;
}

function ScaleKeysDialog({review,pending,onClose,onApply}:{
  review:Extract<LayerToolReview,{key:"scaleKeys"}>; pending:boolean; onClose:()=>void; onApply:(options:LayerToolOptions)=>void;
}) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof keyframeText)=>keyframeText[key][locale];
  const input=useRef<HTMLInputElement>(null);
  const [amount,setAmount]=useState(String(Math.max(review.slots-1,Math.round(review.initialFrames))));
  const [end,setEnd]=useState(false);
  const frames=Number(amount);
  const valid=/^\d+$/.test(amount.trim()) && Number.isSafeInteger(frames) && frames>0;
  const overlap=valid && frames<review.slots-1;
  useEffect(()=>{input.current?.focus();input.current?.select();},[]);
  function submit() {
    if(valid && !overlap && !pending) onApply({token:review.token,value:frames,reverse:end});
  }
  return <AppDialog className="layer-options layer-duration" title={layerToolLabels.scaleKeys[locale]}
    description={layerToolHints.scaleKeys?.[locale]} onClose={onClose}
    secondaryAction={{label:selectionCopy.cancel[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:t("apply"),disabled:pending || !valid || overlap,onClick:submit}}>
    <div className="layer-options__context">
      <span title={review.compName}>{review.compName}</span>
      <strong>{t("summary").replace("{l}",String(review.rows.length)).replace("{n}",String(review.count))}</strong>
    </div>
    <div className="layer-options__choices">
      {[false,true].map(fixEnd=><button type="button" key={String(fixEnd)} disabled={pending}
        aria-pressed={end===fixEnd} onClick={()=>setEnd(fixEnd)}>{t(fixEnd?"end":"start")}</button>)}
    </div>
    <label>{t("targetFrames")}
      <input ref={input} type="text" inputMode="numeric" disabled={pending} value={amount}
        aria-invalid={!valid || overlap} onChange={e=>setAmount(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing) submit();}}/>
    </label>
    <div className="layer-duration__info" aria-live="polite">
      <span>{t("span").replace("{n}",String(Number(review.initialFrames.toFixed(3))))}</span>
      <span>{!valid ? t("wholeFrames") : overlap ? propertyErrors.keysOverlap[locale]
        : Number((100*frames/review.initialFrames).toFixed(2))+"%"}</span>
    </div>
  </AppDialog>;
}

function DurationDialog({review,pending,onClose,onApply}:{
  review:Extract<LayerToolReview,{key:"setDuration"}>; pending:boolean; onClose:()=>void; onApply:(options:LayerToolOptions)=>void;
}) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof layerToolCopy)=>layerToolCopy[key][locale];
  const input=useRef<HTMLInputElement>(null);
  const [seconds,setSeconds]=useState(false);
  const [amount,setAmount]=useState(String(review.initialFrames));
  const {frameDuration}=review;
  const text=amount.trim().replace(",",".");
  const value=Number(text);
  const frames=seconds ? Math.round(value/frameDuration) : value;
  const valid=(seconds ? /^(?:\d+\.?\d*|\.\d+)$/.test(text) && value+1e-7>=frameDuration : /^\d+$/.test(text)) &&
    Number.isSafeInteger(frames) && frames>0;
  const frameTime=(n:number)=>String(Number((n*frameDuration).toFixed(7)));
  useEffect(()=>{input.current?.focus();input.current?.select();},[seconds]);
  function changeUnit(next:boolean) {
    if (seconds===next) return;
    if (valid) setAmount(next ? frameTime(frames) : String(frames));
    setSeconds(next);
  }
  function submit() {
    if (valid && !pending) onApply({token:review.token,value:frames,reverse:false});
  }
  return <AppDialog className="layer-options layer-duration" title={layerToolLabels.setDuration[locale]}
    description={layerToolHints.setDuration?.[locale]} onClose={onClose}
    secondaryAction={{label:selectionCopy.cancel[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:t("apply"),disabled:pending || !valid,onClick:submit}}>
    <div className="layer-options__context">
      <span title={review.compName}>{review.compName}</span>
      <strong>{layerPageCopy.selected[locale].replace("{n}",String(review.rows.length))}</strong>
    </div>
    <div className="layer-duration__controls">
      <input ref={input} value={amount} type="text" inputMode={seconds?"decimal":"numeric"}
        disabled={pending} aria-invalid={!valid} aria-label={layerToolLabels.setDuration[locale]}
        onChange={e=>setAmount(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing) submit();}}/>
      {([false,true] as const).map(unit=><button type="button" key={String(unit)} disabled={pending}
        aria-pressed={seconds===unit} onClick={()=>changeUnit(unit)}>{unit?t("secondUnit"):t("frameUnit")}</button>)}
    </div>
    <div className="layer-duration__info" aria-live="polite">
      {valid ? <><span>{Number((1/frameDuration).toFixed(3))} fps</span>
        <span>{frames} {t("frameUnit")} · {Number((frames*frameDuration).toFixed(4))} {t("secondUnit")}</span></>
        : t("invalidTime")}
    </div>
  </AppDialog>;
}

// AE users can customize label colors, so always display the actual slot number too.
const colors=["#bc6666","#e4d84c","#7ac5c6","#de99b6","#aaa8d3","#e7bd95","#9ad69c","#6584c8",
  "#5cac55","#9b69b9","#e69a3c","#8a6749","#dc69ac","#32bab7","#989090","#407748"];

function LayerOptions({review,pending,onClose,onApply}:{
  review:Exclude<LayerToolReview,{key:"offset"|"setDuration"|"addMarker"|"connectLayers"|"mirrorLayers"}>; pending:boolean; onClose:()=>void; onApply:(opts:LayerToolOptions)=>void;
}) {
  const locale=selectionLocale(useLanguage().languageId);
  const t=(k:keyof typeof layerToolCopy)=>layerToolCopy[k][locale];
  const {key,rows,token}=review;
  const [choice,setChoice]=useState(key==="linkParent" || key==="setLabel" || key==="moveToLayer" ? -1 : 0);
  const [query,setQuery]=useState("");
  const [reverse,setReverse]=useState(false);
  const valid=choice>=0;
  const direction = key==="sortLayers" ? [t("asc"),t("desc")] : [t("first"),t("last")];
  const ordered=reverse ? [...rows].reverse() : rows;
  const sortOrder=review.key==="sortLayers" ? review.orders[choice][reverse && choice!==5 ? 1 : 0] : null;
  const selected=layerPageCopy.selected[locale].replace("{n}",String(rows.length));
  if (review.key==="moveToLayer") {
    const term=query.trim().toLowerCase();
    const byIndex=/^#\d+$/.test(term);
    const matches=review.destinations.filter(row=>byIndex ? "#"+row.index===term :
      row.name.toLowerCase().includes(term) || String(row.index)===term);
    const move=(below:boolean)=>({
      label:below?t("below"):t("above"), disabled:pending || !valid,
      onClick:()=>onApply({token,value:choice,reverse:below})
    });
    return <AppDialog className="layer-options layer-move" title={layerToolLabels.moveToLayer[locale]}
      description={layerToolHints.moveToLayer?.[locale]} onClose={onClose}
      tertiaryAction={{label:selectionCopy.cancel[locale],onClick:onClose,disabled:pending}}
      secondaryAction={move(false)} primaryAction={move(true)}>
      <div className="layer-options__context"><span title={review.compName}>{review.compName}</span><strong>{selected}</strong></div>
      <input type="search" autoFocus disabled={pending} aria-label={t("findTarget")} placeholder={t("findTarget")} value={query}
        onChange={event=>{setQuery(event.target.value);setChoice(-1);}}/>
      <div className="layer-options__rows" key={query}>
        {matches.map(row=><button key={row.index} type="button" aria-pressed={choice===row.index}
          title={row.name} disabled={pending} onClick={()=>setChoice(row.index)}>
          <small>{row.index}</small><span>{row.name}</span>
        </button>)}
        {!matches.length && <div>{t("noMatch")}</div>}
      </div>
    </AppDialog>;
  }
  return <AppDialog className={sortOrder?"layer-options layer-sort":"layer-options"} title={layerToolLabels[key][locale]}
    description={layerToolHints[key]?.[locale]} onClose={onClose}
    secondaryAction={{label:selectionCopy.cancel[locale],onClick:onClose}}
    primaryAction={{label:t("apply"),disabled:pending || !valid,
      onClick:()=>onApply({token,value:choice,reverse:key==="sortLayers" && choice===5 ? false : reverse})}}>
    <div className="layer-options__context"><span title={review.compName}>{review.compName}</span><strong>{selected}</strong></div>
    {key==="setLabel" && <div className="layer-options__palette">
      {colors.map((color,i)=><button type="button" key={i} aria-pressed={choice===i+1} onClick={()=>setChoice(i+1)}>
        <i style={{background:color}}/>{i+1}
      </button>)}
      <button type="button" aria-pressed={choice===0} onClick={()=>setChoice(0)}>{t("none")}</button>
    </div>}
    {key==="linkParent" && <div className="layer-options__rows">
      {rows.map((row,i)=><button key={row.index} type="button" aria-pressed={choice===i} onClick={()=>setChoice(i)}>
        <small>{row.index}</small><span>{row.name}</span>
      </button>)}
    </div>}
    {key==="sortLayers" && <div className="layer-options__sort">
      {([t("name"),t("inPoint"),t("outPoint"),t("byLabel"),t("byType"),t("shuffle"),
        t("byNumber"),t("byLength"),t("bySource")]).map((label,i)=>
        <button key={i} type="button" disabled={pending} aria-pressed={choice===i} onClick={()=>setChoice(i)}>{label}</button>)}
    </div>}
    {key==="sortLayers" && (choice===3 || choice===4) &&
      <div className="layer-options__note">{choice===3?t("labelOrder"):
        reverse ? t("typeOrder").split(/、|, /).reverse().join(locale==="en" || locale==="ko"?", ":"、") : t("typeOrder")}</div>}
    {key!=="linkParent" && key!=="setLabel" && !(key==="sortLayers" && choice===5) && <div className="layer-options__choices">
      {direction.map((label,i)=><button type="button" key={i} aria-pressed={reverse===!!i} onClick={()=>setReverse(!!i)}>{label}</button>)}
    </div>}
    {sortOrder && (choice===6 || choice===8) && <div className="layer-options__note">{t(choice===6?"numberOrder":"sourceOrder")}</div>}
    {sortOrder && <section className="layer-sort__preview" aria-label={t("sortPreview")}>
      <header><strong>{t("sortPreview")}</strong><span>{t("sortIndex")}</span></header>
      <div key={choice+"-"+reverse} className="layer-options__rows" tabIndex={0}>
        {sortOrder.map((source,dest)=><div key={source} className={source===dest?"":"is-moved"}>
          <span title={rows[source].name}>{rows[source].name}</span>
          <small>#{rows[source].index}</small> → <b>#{rows[dest].index}</b>
        </div>)}
      </div>
    </section>}
    {key==="chainParent" && <div className="layer-options__rows">
      {ordered.map((row,i)=><div key={row.index}><small>{row.index}</small><span title={row.name}>{row.name}</span>
        <b>{i ? "← #"+ordered[i-1].index : "—"}</b>
      </div>)}
    </div>}
  </AppDialog>;
}
