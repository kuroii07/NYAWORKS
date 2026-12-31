import {useCompositionSelection} from "../components/useCompositionSelection";
import {useEffect,useRef,useState} from "react";
import {ArrowClockwise,CaretDown,CaretUp,File,FilmStrip,FolderOpen,X} from "@phosphor-icons/react";
import {AppDialog} from "../components/AppDialog";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compLabels,compText} from "../i18n/compositions";
import {cropText} from "../autoCrop/copy";
import {exportText} from "./copy";
import type {ExportReview,ExportRequest,ExportResult,ExportOptions} from "./model";
import "./export.css";

const messages={...compText,...exportText,refresh:cropText.refresh,close:cropText.close};
const storage="nyaworks.compExport.folder.v1";
const all=(review:ExportReview)=>review.rows.map(row=>row.id);
function directory(initial:ExportReview){
  try{return localStorage.getItem(storage)||initial.directory;}catch{return initial.directory;}
}

export function ExportDialog({initial,close}:{initial:ExportReview;close:()=>void}){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:string,n=0)=>(Object.prototype.hasOwnProperty.call(messages,key)?messages[key as keyof typeof messages]:messages.failed)[locale].replace("{n}",String(n));
  const service=useActionService();
  const [review,setReview]=useState(initial),[ids,select]=useState(()=>all(initial));
  const [options,set]=useState<ExportOptions>(()=>({directory:directory(initial),merge:false,title:initial.title,
    version:true,date:false,sub:false,prefix:"",suffix:"",collect:false}));
  const [more,expand]=useState(false),[confirm,ask]=useState(false),[busy,lock]=useState(false);
  const [result,report]=useState<ExportResult>(),[error,warn]=useState("");
  const [plan,show]=useState<{key:string;files:string[];issue?:string}>();
  const block=useRef(false);
  const [revision,recheck]=useState(0);
  const params={...options,token:review.token,ids};
  const key=JSON.stringify([revision,params]);
  const count=options.merge&&ids.length?1:ids.length;
  const canPreview=!!count && !!options.directory;
  const checking=canPreview && plan?.key!==key;
  // Keep the last names mounted during validation. Only a matching plan can be written.
  const previewFiles=canPreview && plan ? plan.files : [];
  const files=plan?.key===key && canPreview ? plan.files : [];
  const canSubmit=!busy && review.ready && files.length>0;
  const revalidating=!confirm && (busy || checking) && review.ready && previewFiles.length>0;
  const issue=error || (!ids.length?"projectSelection":!review.ready?"saveFirst":!options.directory?"directory":plan?.key===key?plan.issue:"");
  const run=(req?:ExportRequest)=>service.run(compId("compExport"),req?{composition:req}:undefined);
  useEffect(()=>{
    if(!canPreview){show(undefined);return;}
    if(busy)return;
    let current=true;
    async function preview(){
      try{
        const reply=await run({...params,op:"planExport"});
        if(current && reply.error?.code==="stale" && review.selection){
          // A quick second selection can beat the regular probe. Keep the previous names
          // visible until the replacement plan is ready. The old plan cannot be submitted.
          const latest=await run();
          if(!current)return;
          if(latest.success && (latest.data as ExportReview).token!==review.token){
            replaceReview(latest.data as ExportReview,false);
            ask(false);report(undefined);warn("");
            return;
          }
        }
        if(current)show(reply.success?{key,files:(reply.data as {files:string[]}).files}:{key,files:[],issue:reply.error?.code||"failed"});
      }catch{if(current)show({key,files:[],issue:"failed"});}
    }
    const timer=setTimeout(preview,120);
    return ()=>{current=false;clearTimeout(timer);};
  },[key,busy,service]);

  function reset(){ask(false);warn("");report(undefined);recheck(n=>n+1);}
  function update(changes:Partial<ExportOptions>){
    if(Object.entries(changes).every(([field,v])=>options[field as keyof ExportOptions]===v))return;
    reset();set(prev=>({...prev,...changes}));}
  function replaceReview(next:ExportReview,resetIds:boolean){
    const same=JSON.stringify(all(next))===JSON.stringify(all(review));
    setReview(next);
    if(resetIds || !same)select(all(next));
    set(prev=>({...prev,directory:prev.directory||next.directory,title:prev.title===review.title?next.title:prev.title}));
  }
  async function perform(action:"refresh"|"pick"|"export"|"follow"){
    if(block.current)return;
    block.current=true;lock(true);warn("");report(undefined);
    try{
      if(action==="pick"){
        const reply=await run({op:"pickDirectory",prompt:t("choose")});
        if(!reply.success){warn(reply.error?.code||"directory");return;}
        const path=(reply.data as {directory:string}).directory;
        if(path){
          update({directory:path});
          try{localStorage.setItem(storage,path);}catch{/* Session only. */}
        }
        return;
      }
      if(action==="export"){
        const reply=await run({...params,op:"writeExport",files});
        if(reply.success)report(reply.data as ExportResult);
        else{
          const reason=reply.error?.code||"failed";
          warn(reason);
          if(reason!=="stale" && reason!=="saveFirst")return;
        }
      }
      const reply=await run();
      if(!reply.success){warn("refresh");return;}
      replaceReview(reply.data as ExportReview,action==="refresh");
    }catch{warn("failed");}
    finally{ask(false);recheck(n=>n+1);block.current=false;lock(false);}
  }
  useCompositionSelection("compExport",review.selection,busy,()=>void perform("follow"));
  const toggle=(field:"collect"|"version"|"date"|"sub")=><label className="ce-check">
    <input type="checkbox" checked={options[field]} onChange={()=>update({[field]:!options[field]})}/>{t(field)}</label>;
  const entry=(field:"prefix"|"suffix"|"title")=><label className="ce-input">{t(field)}
    <input type="text" value={options[field]} onChange={e=>update({[field]:e.target.value})}/></label>;
  const exit=()=>{if(!block.current)close();};
  const list=(paths:string[])=>paths.map(path=><div key={path}><File size={14}/><span>{path}</span></div>);
  const submit=()=>{
    if(block.current || !canSubmit)return;
    if(confirm)void perform("export");else{warn("");ask(true);}
  };
  return <AppDialog className={revalidating?"layer-options ce-dialog ce-revalidating":"layer-options ce-dialog"} title={compLabels.compExport[locale]} onClose={exit} closeOnBackdrop={false}
    headerAction={<><button disabled={busy} title={t("refresh")} aria-label={t("refresh")} onClick={()=>void perform("refresh")}><ArrowClockwise size={15}/></button>
      <button disabled={busy} title={t("close")} aria-label={t("close")} onClick={exit}><X size={15}/></button></>}
    secondaryAction={{label:t(confirm?"back":"close"),disabled:busy,onClick:confirm?()=>ask(false):exit}}
    primaryAction={{label:t(confirm?"confirm":"submit",count),disabled:!canSubmit,onClick:submit}}
    actionHint={<div className="ce-note" role={issue || confirm || !review.ready?"alert":"status"}>
      {busy&&confirm?t("busy"):issue?t(issue):!review.ready?t("saveFirst"):confirm?t("notice"):result?
        <><strong>{t("done")} × {result.files.length}{options.collect?" · "+t("copied")+" × "+result.copied:""}</strong>
          {result.warnings.map(k=><div key={k} role="alert">{t(k)}</div>)}</>:t("protect")}
    </div>}>
    {!confirm?<fieldset disabled={busy}>
      <div className="ce-line"><b>{t(review.project?"project":"active")}</b><strong>{t("selected",ids.length)}</strong></div>
      <div className="ce-box ce-items">
        {review.rows.map(row=><label key={row.id} className="ce-check">
          <input type="checkbox" checked={ids.includes(row.id)} onChange={()=>{
            reset();select(all(review).filter(id=>id===row.id?!ids.includes(id):ids.includes(id)));
          }}/><FilmStrip size={15}/><span title={row.name}>{row.name}</span><small>{row.width} × {row.height}</small>
        </label>)}
        {!!review.skipped&&<small>{t("skipped")} × {review.skipped}</small>}
      </div>
      <b>{t("mode")}</b>
      <div className="layer-options__choices">
        {[false,true].map(merge=><button key={String(merge)} aria-pressed={options.merge===merge} onClick={()=>update({merge})}>{t(merge?"merge":"separate")}</button>)}
      </div>
      {options.merge&&entry("title")}
      <b>{t("folder")}</b>
      <button className="ce-folder" title={options.directory||t("choose")} onClick={()=>void perform("pick")}><FolderOpen size={16}/><span>{options.directory||t("choose")}</span><CaretDown size={12}/></button>
      {toggle("collect")}
      <div className="ce-help">
        <small aria-hidden={options.collect}>{t("link")}</small>
        <small aria-hidden={!options.collect}>{t("relink")}</small>
      </div>
      <button className="ce-more" aria-expanded={more} onClick={()=>expand(!more)}>{more?<CaretUp/>:<CaretDown/>}{t("more")}
        {!more&&options.version&&<small>{t("version")}</small>}</button>
      {more&&<div className="ce-options"><div>{entry("prefix")}{entry("suffix")}</div>{toggle("version")}{toggle("sub")}{toggle("date")}</div>}
    </fieldset>:<div className="ce-summary"><strong>{t(options.merge?"merge":"separate")} · {t("selected",ids.length)}</strong><span>{options.directory}</span><small>{t(options.collect?"relink":"link")}</small></div>}
    <div className="ce-box ce-files" aria-busy={busy || checking}>
      <div className="ce-line"><b>{t("preview")}</b><small>{t("include")}</small></div>
      {checking && !previewFiles.length?Array.from({length:Math.min(count,4)},(_,i)=>
        <div className="ce-placeholder" key={i} aria-hidden="true"><File size={14}/><span>…</span></div>):list(previewFiles)}
    </div>
    {!confirm&&result&&<details className="ce-files"><summary>{t("done")} × {result.files.length}</summary>{list(result.files)}</details>}
  </AppDialog>;
}
