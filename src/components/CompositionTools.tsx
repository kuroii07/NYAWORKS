import {TrimDialog} from "./TrimDialog";
import {UsageDialog,PaddingDialog} from "./CompositionNavigation";
import {GuideDialog} from "../guides/GuideDialog";
import {ExportDialog} from "../compExport/ExportDialog";
import {SizeDialog,type SizeSession} from "../compSize/SizeDialog";
import {AutoCrop} from "../autoCrop/AutoCrop";
import {useRef,useState} from "react";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {type CompRequest,type CompResult,type ParentReview} from "../actions/compositions";
import type {ActionResult} from "../actions/types";
import {useLanguage} from "../i18n/LanguageProvider";
import {compLabels,compText,type CompKey} from "../i18n/compositions";
import {selectionLocale} from "../i18n/selection";
import {keyframeText} from "../i18n/layerTools";
import {useToast} from "../notifications/ToastProvider";
import {AppDialog} from "./AppDialog";
import "./compositionTools.css";

function isSettings(key:CompKey):key is "compOptions"|"compSize"|"compFps"|"compDuration"{
  return key==="compOptions" || key==="compSize" || key==="compFps" || key==="compDuration";
}
type Review=import("../actions/compositions").TrimReview|import("../actions/compositions").UsageReview|{kind:"padding"}|import("../guides/model").Review|import("../compExport/model").ExportReview|SizeSession|ParentReview|{kind:"openCrop"};
type Run=(key:CompKey,request?:CompRequest)=>Promise<void>;

export function useCompositionTools(){
  const service=useActionService();
  const locale=selectionLocale(useLanguage().languageId);
  const {toast}=useToast();
  const [review,setReview]=useState<Review|null>(null);
  const busy=useRef(false);
  const [pending,setPending]=useState(false);
  const t=(key:keyof typeof compText)=>compText[key][locale];
  function receive(key:CompKey,result:ActionResult){
    const data=result.data as CompResult|undefined;
    if(!result.success || !data){
      const reason=result.error?.code;
      if(reason==="stale" && !isSettings(key) && key!=="compUsage" && key!=="trimWorkArea" && key!=="endToLayers")setReview(null);
      toast.warning(reason && Object.prototype.hasOwnProperty.call(compText,reason)?t(reason as keyof typeof compText):t("failed"));
      return;
    }
    if(data.kind==="trim" || data.kind==="usage" || data.kind==="guides" || data.kind==="exportReview"){setReview(data);return;}
    if(data.kind==="size" && isSettings(key)){setReview({...data,entry:key});return;}
    if(data.kind==="size" || data.kind==="nested")return;
    if(data.kind==="openCrop" || data.kind==="parents"){setReview(data);return;}
    if(isSettings(key)){
      if(data.next)setReview({...data.next,entry:key,applied:{key,name:data.name,count:data.count}});
      else {
        setReview(prev=>prev?.kind==="size"?{...prev,applied:undefined,needsRefresh:true}:prev);
        toast.info(compLabels[key][locale]+" · "+(data.name||data.count));
      }
      if(data.issues)toast.warning(t("reviewLinks")+" ("+data.issues+")");
      return;
    }
    if(key==="compUsage"){
      toast.info(data.name+(data.notice?" · "+t("lockedUse"):""));
      return;
    }
    setReview(null);
    if(key==="duplicateComp" && data.total){
      const summary=[data.name||compLabels[key][locale]+" × "+data.count,t("independent")+" "+data.total,
        data.skipped?t("skipped")+" "+data.skipped:""].filter(Boolean).join(" · ");
      if(data.issues)toast.warning(summary+" · "+t("reviewLinks")+" ("+data.issues+")",{duration:6500});
      else toast.success(summary);
      return;
    }
    const note=data.notice && Object.prototype.hasOwnProperty.call(compText,data.notice)?t(data.notice as keyof typeof compText):"";
    toast.info([compLabels[key][locale],!data.count?t("same"):data.name||String(data.count),note,
      data.skipped?t("skipped")+" "+data.skipped:""].filter(Boolean).join(" · "));
  }
  const run=async(key:CompKey,request?:CompRequest,selection?:string)=>{
    if(busy.current)return;
    busy.current=true;setPending(true);
    try{
      const result=await service.run(compId(key),request?{composition:request}:undefined);
      if(isSettings(key) && !request && (result.error?.code==="projectSelection" || result.error?.code==="noComp") && review?.kind==="size"){
        setReview({...review,selection:selection||review.selection,empty:true,needsRefresh:true,applied:undefined});
        return;
      }
      receive(key,result);
      if(result.error?.code==="stale" && (isSettings(key) || key==="compUsage" || key==="trimWorkArea" || key==="endToLayers"))receive(key,await service.run(compId(key)));
    }catch{toast.warning(t("failed"));}
    finally{busy.current=false;setPending(false);}
  };
  const close=()=>{if(!busy.current)setReview(null);};
  const dialog=review?.kind==="trim"?<TrimDialog review={review} pending={pending} close={close} run={request=>void run(review.tool,request)}/>:
    review?.kind==="usage"?<UsageDialog review={review} pending={pending} close={close} run={request=>void run("compUsage",request)}/>:
    review?.kind==="padding"?<PaddingDialog pending={pending} close={close} apply={(before,after)=>void run("workFromKeys",{op:"padding",before,after})}/>:
    review?.kind==="guides"?<GuideDialog initial={review} close={close}/>:review?.kind==="exportReview"?<ExportDialog initial={review} close={close}/>:review?.kind==="size"?<SizeDialog review={review} pending={pending} close={close} submit={(key,request)=>void run(key,request)} refresh={(key,selection)=>void run(key,undefined,selection)}/>:
    review?.kind==="openCrop"?<AutoCrop onClose={close}/>:
    review?.kind==="parents"?<ParentDialog review={review} run={run} close={close} pending={pending}/>:null;
  return {pending,run,receive,dialog,openPadding:()=>setReview({kind:"padding"})};
}

type Props<R>={review:R;pending:boolean;run:Run;close:()=>void};
function ParentDialog({review,run,pending,close}:Props<ParentReview>){
  const locale=selectionLocale(useLanguage().languageId);
  return <AppDialog title={compText.choose[locale]} className="layer-options comp-options" onClose={close}
    primaryAction={{label:keyframeText.close[locale],onClick:close,disabled:pending}}>
    <div className="comp-parents">{review.options.map(p=>
      <button key={p.parentId+"-"+p.layerId} type="button" disabled={pending}
        onClick={()=>run("parentComp",{op:"choose",childId:review.childId,parentId:p.parentId,layerId:p.layerId,index:p.index})}>
        <strong>{p.name}</strong><span>#{p.index}　{p.layer}</span>
      </button>)}</div>
  </AppDialog>;
}
