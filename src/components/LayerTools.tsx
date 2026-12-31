import { CleanupDialog } from "./CleanupDialog";
import { cleanupPreview,isCleanup,type CleanupReview } from "../actions/cleanup";
import { cleanupText } from "../i18n/cleanup";
import { ExpressionUtilitiesDialog } from "./ExpressionUtilitiesDialog";
import { validUtilityReview } from "../expressions/types";
import { utilityText,utilityHints } from "../i18n/expressionUtilities";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useActionService } from "../actions/ActionServiceProvider";
import { getLayerFailureMessage } from "../actions/layerFeedback";
import { MotionDialog } from "./MotionDialog";
import { ExpressionDialog } from "./ExpressionDialog";
import { expressionText } from "../i18n/layerTools";
import { isExpression,isMotion,isKeyTool, layerToolId, needsDialog, toolGroups, isPropertyDialog } from "../actions/definitions/layerTools";
import { isToolReview, markerShortcut, type LayerToolOptions, type LayerToolReview } from "../actions/layerTools";
import type { ActionResult } from "../actions/types";
import { layerToolIcons } from "../icons/actionIcons";
import { useLanguage } from "../i18n/LanguageProvider";
import { layerPageCopy } from "../i18n/layerPage";
import { distributionCopy, layerToolCopy, layerToolHints, layerToolLabels, markerCopy, type LayerTool } from "../i18n/layerTools";
import { LayerPropertyDialog } from "./LayerPropertyDialog";
import { motionText,keyframeText, propertyCopy, propertyErrors } from "../i18n/layerTools";
import { LayerConnectionDialog } from "./LayerConnectionDialog";
import { connectionCopy } from "../i18n/layerTools";
import { mirrorCopy } from "../i18n/layerTools";
import { LayerMirrorDialog } from "./LayerMirrorDialog";
import { LayerMarkerDialog } from "./LayerMarkerDialog";
import { selectionLocale, selectionCopy } from "../i18n/selection";
import { useToast } from "../notifications/ToastProvider";
import { AppDialog } from "./AppDialog";
import { ValueDialog } from "./ValueDialog";
import { StaggerDialog } from "./StaggerDialog";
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
  const [staggerBase,setStaggerBase]=useState<Extract<LayerToolReview,{key:"staggerKeys"}>|null>(null);
  const [staggerStale,setStaggerStale]=useState(false);
  const [pending,setPending] = useState(false);
  const busy = useRef(false);
  const offsetTrigger = useRef<DOMRect | undefined>(undefined);

  const liveToken=review?.key==="expressionLibrary"?review.token:undefined;
  const [syncFailed,setSyncFailed]=useState(false);
  useEffect(()=>{
    if(!liveToken || pending){setSyncFailed(false);return;}
    let stopped=false,checking=false;
    async function sync(){
      if(stopped || checking || busy.current || document.hidden)return;
      checking=true;
      try{
        const result=await service.run(layerToolId("expressionLibrary"),{layerTool:{utility:{op:"sync",token:liveToken}}});
        if(stopped || busy.current)return;
        setSyncFailed(!result.success);
        const next=result.data;
        if(result.success && validUtilityReview(next) && next.key==="expressionLibrary"){
          setReview(prev=>prev?.key==="expressionLibrary" && prev.token===liveToken?next:prev);
        }
      }catch{if(!stopped && !busy.current)setSyncFailed(true);}
      finally{checking=false;}
    }
    const timer=window.setInterval(sync,650);
    window.addEventListener("focus",sync);
    document.addEventListener("visibilitychange",sync);
    return ()=>{
      stopped=true;window.clearInterval(timer);
      window.removeEventListener("focus",sync);
      document.removeEventListener("visibilitychange",sync);
    };
  },[liveToken,pending,service]);

  const [keyWindow,setKeyWindow]=useState<KeyWindow|null>(null);

  function reportClipboard(text:string,warning:boolean){
    setKeyWindow(current=>current && {...current,notice:{text,warning}});
  }

  function receive(key:LayerTool,result:ActionResult,options?:LayerToolOptions) {
    if(key==="removeExpressions" && !result.success && result.error?.code==="exprEmpty"){
      setReview(null);toast.info(layerToolLabels[key][locale]+" · "+cleanupText.empty[locale]);return;
    }
    if(isCleanup(key) && !result.success && result.error?.code==="cleanupScan") {
      setReview(null);toast.warning(cleanupText.failed[locale]);return;
    }
    if(!result.success && key in utilityHints){
      const code=result.error?.code;
      const message=key==="expressionLibrary" && code==="stale"?utilityText.changed[locale]:code && code in utilityText?utilityText[code as keyof typeof utilityText][locale]:code==="no-active-comp"?utilityText.noActive[locale]:utilityText.utilityFailed[locale];
      toast.warning(message);return;
    }
    if(result.success && key in utilityHints && !validUtilityReview(result.data)){
      const data=result.data as {notice?:string};
      toast.info(data.notice && data.notice in utilityText?utilityText[data.notice as keyof typeof utilityText][locale]:utilityText.applied[locale]);return;
    }
    const op=options && "keys" in options ? options.keys : undefined;
    if(result.success && (key==="copyKeys" || key==="curveKeys")) {
      const data=result.data as Omit<KeyWindow,"key">;
      if(!op || op==="copy" || op==="clear" || op==="read") {
        setKeyWindow({key,count:data.count,layers:data.layers,curve:data.curve,delta:data.delta,rhythm:data.rhythm});
        return;
      }
    }
    if (result.success && isToolReview(result.data)) {
      if(result.data.key==="staggerKeys") {
        setStaggerBase(result.data);
        setStaggerStale(false);
      }
      setReview(result.data);
      return;
    }
    if (key==="staggerKeys" && review?.key==="staggerKeys") setStaggerStale(true);
    else if(!(key==="switchExpressions" && result.success && options && "expression" in options && options.expression!=="restore"))setReview(null);
    const clipboard=keyWindow?.key==="copyKeys" && isKeyTool(key);
    if (!result.success) {
      const code = result.error?.code;
      if ((key==="staggerKeys" || key==="valueKeys") && code==="stale") return;
      if (code && Object.prototype.hasOwnProperty.call(propertyErrors,code)) {
        const message=propertyErrors[code as keyof typeof propertyErrors][locale]+((isKeyTool(key) || isMotion(key)) && result.error?.detail ? " · "+result.error.detail : "");
        return clipboard ? reportClipboard(message,true) : toast.warning(message);
      }
      if(clipboard) {
        const message=code==="partial" ? layerToolCopy.partial[locale] : code==="locked" ? copy.home.alignmentFeedback.lockedLayer : getLayerFailureMessage(result.error,copy.home.layerFeedback);
        return reportClipboard(message,true);
      }
      if(code==="valueRestored" || code==="valueRange") return toast.warning(propertyErrors[code][locale]);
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
    if(isCleanup(key) || key==="removeExpressions"){
      const resultText=count?cleanupText.done[locale].replace("{n}",String(count)):cleanupText.empty[locale];
      const skipped=data?.skipped?" · "+cleanupText.skipped[locale].replace("{n}",String(data.skipped)):"";
      toast.info(layerToolLabels[key][locale]+" · "+resultText+skipped);
      if(count)onChanged?.();
      return;
    }
    if(isExpression(key) && options && "expression" in options) {
      if(options.expression==="copy")return toast.success(expressionText.copied[locale]);
      if(!count && options.expression==="restore")return toast.info(expressionText.cleared[locale]);
      return count ? toast.success(expressionText.done[locale].replace("{n}",String(count))) : toast.info(layerToolCopy.unchanged[locale]);
    }
    if(key==="separateDimensions")return count ? toast.success(layerToolLabels[key][locale]+" · "+motionText.count[locale].replace("{n}",String(count))) : toast.info(layerToolCopy.unchanged[locale]);
    if(isMotion(key)) return count ? toast.success(motionText.done[locale].replace("{n}",String(count))) : toast.info(layerToolCopy.unchanged[locale]);
    if (isKeyTool(key)) {
      if (!count && (key==="spaceKeys" || key==="staggerKeys" || key==="valueKeys")) return toast.info(keyframeText.unchanged[locale]);
      const layers=(result.data as {layers:number}).layers;
      if(op==="rhythm" && !count) return reportClipboard(keyframeText.unchanged[locale],false);
      const label=op==="ease" || op==="values" || op==="rhythm" ? keyframeText[op] : layerToolLabels[key];
      const message=label[locale]+" · "+keyframeText.summary[locale]
        .replace("{l}",String(layers)).replace("{n}",String(count));
      return clipboard ? reportClipboard(message,false) : toast.success(message);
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
      const result=await service.run(layerToolId(key),options ? {layerTool:options}
        : key==="soloLayers" && byLabel ? {layerModifier:"ctrl"} : undefined);
      if(key==="valueKeys" && options && result.success) {
        // The value preview token is consumed after an edit. Read back actual values and keep the dialog open.
        const fresh=await service.run(layerToolId(key));
        if(fresh.success && isToolReview(fresh.data) && fresh.data.key==="valueKeys") {
          setReview(fresh.data);
        } else if(!fresh.success) {
          toast.warning(propertyErrors.stale[locale]);
        }
        return;
      }
      if(key==="staggerKeys" && options && result.success) {
        // A write consumes the host token. Keep the dialog mounted and read back actual key times.
        const fresh=await service.run(layerToolId(key));
        if(fresh.success && isToolReview(fresh.data) && fresh.data.key==="staggerKeys") {
          setReview(fresh.data);
          setStaggerStale(false);
        } else {
          setStaggerStale(true);
          if(!fresh.success) receive(key,fresh);
        }
        return;
      }
      receive(key,result,options);
      if(key==="switchExpressions" && result.success && options && "expression" in options && options.expression!=="restore"){
        const fresh=await service.run(layerToolId(key));
        if(fresh.success && isToolReview(fresh.data) && fresh.data.key===key)setReview(fresh.data);
        else {setReview(null);toast.warning(propertyErrors.stale[locale]);}
      }
    } catch {
      if(key==="staggerKeys" && review?.key==="staggerKeys") setStaggerStale(true);
      toast.error(copy.home.layerFeedback.hostError);
    } finally {
      busy.current=false;
      setPending(false);
    }
  }
  const close = ()=>{if (!busy.current) setReview(null);};
  const dialog = keyWindow ? <KeyDialog state={keyWindow} pending={pending} onRun={run}
    onClose={()=>{if(!busy.current)setKeyWindow(null);}}/> : review && ("cleanup" in review
    ? <CleanupDialog key={review.token} review={review} pending={pending} onClose={close} onRun={cleanup=>run(review.key,{cleanup})}/>
    : "utility" in review
    ? <ExpressionUtilitiesDialog syncFailed={syncFailed} review={review} pending={pending} onClose={close} onRun={utility=>run(review.key,{utility})}/>
    : review.key==="distributeLayers" || review.key==="gridLayers" || review.key==="radialLayers"
    ? <LayerDistributionDialog key={review.token} review={review} pending={pending} onClose={close}
        onApply={options=>run(review.key,options)}/>
    : "saved" in review
    ? <ExpressionDialog key={review.token} review={review} pending={pending} onClose={close}
        onRead={()=>run(review.key,review.key==="removeExpressions"?{expressionPreview:true}:undefined)} onApply={(expression,picks)=>run(review.key,{token:review.token,expression,picks})}/>
    : review.key==="wiggle" || review.key==="overshoot" || review.key==="loopMotion"
      || review.key==="bounceMotion" || review.key==="spinMotion" || review.key==="swingMotion" || review.key==="followMotion" || review.key==="elasticScale" || review.key==="universalLoop" || review.key==="stepMotion" || review.key==="markerTrigger"
      || review.key==="arrowMotion" || review.key==="typeMotion" || review.key==="numberMotion" || review.key==="fadeMotion" || review.key==="blinkMotion"
    ? <MotionDialog key={review.token} review={review} pending={pending} onClose={close}
        onRead={()=>run(review.key)} onApply={motion=>run(review.key,{token:review.token,motion})}/>
    : "values" in review
    ? <LayerPropertyDialog key={review.token} review={review} pending={pending} onClose={close}
        onApply={options=>run(review.key,options)}/>
    : review.key==="valueKeys"
    ? <ValueDialog key={review.token} review={review} pending={pending} onClose={close}
        onRead={()=>run("valueKeys")} onApply={edit=>run("valueKeys",{token:review.token,edit})}/>
    : review.key==="staggerKeys"
    ? <StaggerDialog review={review} original={staggerBase ?? review} stale={staggerStale}
        pending={pending} onClose={close} onRead={()=>run("staggerKeys")}
        onApply={(stagger,atPlayhead)=>run("staggerKeys",{token:review.token,stagger,...(atPlayhead?{atPlayhead}: {})})}/>
    : review.key==="offset"
    ? <LayerOffsetDialog key={review.token} review={review} pending={pending} trigger={offsetTrigger.current}
        onClose={close} onRun={options=>run("offset",options)}/>
    : review.key==="mirrorLayers"
      ? <LayerMirrorDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("mirrorLayers",options)}/>
    : review.key==="connectLayers"
      ? <LayerConnectionDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("connectLayers",options)}/>
    : review.key==="addMarker"
      ? <LayerMarkerDialog key={review.token} review={review} colors={colors} pending={pending} onClose={close} onApply={options=>run("addMarker",options)}/>
    : review.key==="setDuration"
      ? <DurationDialog key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run("setDuration",options)}/>
      : <LayerOptions key={review.token} review={review} pending={pending} onClose={close} onApply={options=>run(review.key,options)} />);
  function activate(key:LayerTool,event:{ctrlKey:boolean;metaKey:boolean;shiftKey?:boolean;altKey?:boolean;currentTarget:HTMLElement}) {
    if (key==="removeExpressions" && event.shiftKey) return run(key,{expressionPreview:true});
    if (isCleanup(key) && event.shiftKey) return run(key,{cleanup:cleanupPreview(key)});
    if (key==="cloneKeys" && event.altKey) return run(key,{keys:"reverseClone"});
    if (key==="offset") offsetTrigger.current=event.currentTarget.getBoundingClientRect();
    if (key==="mirrorLayers" && event.shiftKey) return run(key,{mirror:"settings"});
    if (key==="connectLayers" && event.shiftKey) return run(key,{connection:"settings"});
    const marker=key==="addMarker" && markerShortcut(event);
    if(marker) return run(key,{marker});
    return run(key,undefined,event.ctrlKey || event.metaKey);
  }
  return {run,activate,receive,pending,dialog,cleanupHint:(key:LayerTool)=>isCleanup(key) || key==="removeExpressions"?layerToolHints[key]?.[locale]:undefined,mirrorHint:layerToolHints.mirrorLayers?.[locale],connectHint:layerToolHints.connectLayers?.[locale],soloHint:layerToolHints.soloLayers?.[locale],markerHint:layerToolHints.addMarker?.[locale]};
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
  review:Exclude<LayerToolReview,CleanupReview|import("../expressions/types").UtilityReview|{key:"offset"|"setDuration"|"addMarker"|"connectLayers"|"mirrorLayers"}>; pending:boolean; onClose:()=>void; onApply:(opts:LayerToolOptions)=>void;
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
