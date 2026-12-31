import { useEffect,useLayoutEffect,useRef,useState } from "react";
import { BookOpen,Star,Plus,DownloadSimple,UploadSimple,Warning,CheckCircle } from "@phosphor-icons/react";
import { AppDialog } from "./AppDialog";
import { SettingSelect } from "./SettingSelect";
import { useLanguage } from "../i18n/LanguageProvider";
import { selectionLocale } from "../i18n/selection";
import { keyframeText } from "../i18n/layerTools";
import { utilityLabels,utilityText } from "../i18n/expressionUtilities";
import { builtinLibrary,emptyLibrary,LIBRARY_KEY,mergeLibrary,parseLibrary,readLibrary,writeLibrary,type LibraryEntry,type LibraryState } from "../expressions/library";
import type { UtilityRequest,UtilityReview,UtilityRow } from "../expressions/types";
import "./expressionUtilities.css";

type Props={syncFailed?:boolean;review:UtilityReview;pending:boolean;onClose:()=>void;onRun:(request:UtilityRequest)=>void};
const newEntry=():LibraryEntry=>({id:"custom-"+Date.now()+"-"+Math.random().toString(36).slice(2,8),name:"",description:"",tags:"",type:"any",code:""});
export function ExpressionUtilitiesDialog({review,pending,onClose,onRun,syncFailed=false}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(id:keyof typeof utilityText)=>utilityText[id][locale];
  const {key,rows,token}=review;
  const library=key==="expressionLibrary",repair=key==="repairExpressions",bake=key==="bakeExpressions";
  const [storageError,setStorageError]=useState("");
  const [state,setState]=useState<LibraryState>(()=>{try{return readLibrary();}catch{return emptyLibrary();}});
  const corrupt=useRef(false);
  useEffect(()=>{try{readLibrary();}catch{corrupt.current=true;setStorageError(t("storageError"));}},[]);
  const [tab,setTab]=useState<"builtin"|"mine"|"favorites">("builtin");
  const [query,setQuery]=useState("");
  const [selected,setSelected]=useState("cycle");
  const [editing,setEditing]=useState(false);
  const [draft,setDraft]=useState<LibraryEntry>(newEntry);
  const [io,setIo]=useState<"import"|"export"|null>(null);
  const [json,setJson]=useState("");
  const [notice,setNotice]=useState("");
  const [consent,setConsent]=useState(false);
  const [deleteConsent,setDeleteConsent]=useState(false);
  const [picks,setPicks]=useState<number[]>([]);
  const [start,setStart]=useState(String(review.start));
  const [end,setEnd]=useState(String(review.end));
  const [step,setStep]=useState("1");
  const builtin=builtinLibrary.find(e=>e.id===selected);
  const custom=state.entries.find(e=>e.id===selected);
  const currentName=builtin?.name[locale] || draft.name;
  const visibleTargets=rows.map((row,i)=>({row,i})).filter(({row})=>!row.autoFor || row.autoFor===builtin?.id);
  const sources=visibleTargets.map(({row})=>row).filter(r=>!!r.code);
  function compatible(row:UtilityRow){
    if(row.autoFor && row.autoFor!==builtin?.id)return false;
    if(!library)return true;
    if(!builtin)return draft.type==="any" || draft.type===row.type;
    if(builtin.type==="text")return row.type==="text";
    if(!["scalar","vector","color"].includes(row.type))return false;
    if(builtin.requirements==="keys" && row.keys<2)return false;
    if(builtin.type==="scale")return row.matchName==="ADBE Scale";
    if(builtin.type==="rotation")return /^ADBE Rotate [XYZ]$/.test(row.matchName);
    if(builtin.type==="opacity")return /Opacity$/.test(row.matchName);
    return true;
  }
  const canPick=(row:UtilityRow)=>!row.locked && compatible(row) && (library || (bake?row.enabled && !row.error && row.type!=="unsupported":repair?!!row.candidate && !!row.error:true));
  useLayoutEffect(()=>{
    setPicks(rows.map((_,i)=>i).filter(i=>library?!rows[i].locked:canPick(rows[i])));setConsent(false);
  },[token]);
  const allowed=picks.filter(i=>rows[i] && canPick(rows[i]) && (!library || !rows[i].code || consent));
  const validRange=[start,end,step].every(s=>s.trim()!=="" && Number.isSafeInteger(Number(s))) && Number(start)>=0 && Number(end)>=Number(start) && Number(step)>=1 && Number(end)<=review.maxFrame;
  const sampleCount=validRange?(Math.ceil((Number(end)-Number(start))/Number(step))+1)*allowed.length:0;
  const valid=allowed.length>0 && (library?!syncFailed && (!!builtin || (!!(custom||editing) && !!draft.code.trim())):repair?consent:bake?validRange && sampleCount<=10000:true);
  function mismatch(row:UtilityRow){
    if(row.locked)return t("locked");
    if(builtin?.requirements==="keys" && ["scalar","vector","color"].includes(row.type) && row.keys<2)
      return t("fewKeys").replace("{n}",String(row.keys));
    return t("matchProperty").replace("{type}",t((builtin?.type??draft.type) as keyof typeof utilityText));
  }
  function applicationHint(){
    if(syncFailed)return t("syncError");
    if(!builtin && !custom && !editing)return t("selectEntry");
    if(!builtin && !draft.code.trim())return t("needCode");
    if(!review.compName)return t("noActive");
    if(!visibleTargets.length){
      if(!review.layerOnly)return t("selectLayer");
      if(builtin?.requirements==="keys")return t("pickKeyed");
      if(builtin && builtin.type!=="numeric")return t("matchProperty").replace("{type}",t(builtin.type));
      return t("pickProperty");
    }
    if(!visibleTargets.some(({row})=>canPick(row)))return mismatch(visibleTargets.find(({row})=>!row.locked)?.row??visibleTargets[0].row);
    if(!allowed.length)return picks.some(i=>rows[i] && canPick(rows[i]) && rows[i].code)?t("hasCode"):t("checkTarget");
    const target=rows[allowed[0]];
    const summary=allowed.length===1?target.name+" / "+target.property:
      (target.autoFor?target.property+" · ":"")+allowed.length+" / "+visibleTargets.length;
    return (target.autoFor?t("autoTarget"):t("targets"))+" · "+summary;
  }
  function commit(next:LibraryState){
    try{
      if(corrupt.current){
        localStorage.setItem(LIBRARY_KEY+".backup",localStorage.getItem(LIBRARY_KEY)||"");corrupt.current=false;
      }
      writeLibrary(next);setState(next);setStorageError("");setNotice(t("saved"));return true;
    }catch{setStorageError(t("storageError"));return false;}
  }
  function choose(id:string){
    setEditing(false);setSelected(id);setConsent(false);setDeleteConsent(false);setNotice("");
    const e=state.entries.find(e=>e.id===id);if(e)setDraft({...e});
  }
  function save(){
    if(!draft.name.trim() || !draft.code.trim())return;
    const entry={...draft,name:draft.name.trim()};
    const next={...state,entries:[...state.entries.filter(e=>e.id!==entry.id),entry]};
    if(commit(next)){setEditing(false);setSelected(entry.id);setTab("mine");}
  }
  function create(){setEditing(true);setQuery("");setConsent(false);setSelected("");setDraft(newEntry());setTab("mine");setNotice("");setDeleteConsent(false);}
  function duplicate(){setEditing(true);setQuery("");setConsent(false);setDeleteConsent(false);
    const entry=builtin?{...newEntry(),name:builtin.name[locale],description:t(builtin.requirements),tags:builtin.tags,type:builtin.type==="text"?"text":builtin.type==="numeric"?"any":builtin.type==="scale"?"vector":"scalar",code:builtin.code}:{...draft,id:newEntry().id};
    setDraft(entry);setSelected("");setTab("mine");setNotice("");
  }
  function source(){setEditing(true);setQuery("");setConsent(false);setDeleteConsent(false);
    if(sources.length!==1){setNotice(t("fullSource"));return;}
    setDraft({...newEntry(),name:(sources[0].name+" · "+sources[0].property).slice(0,100),code:sources[0].code,type:options.some(t=>t===sources[0].type)?sources[0].type:"any"});
    setSelected("");setTab("mine");setNotice("");
  }
  function toggleFavorite(id:string){commit({...state,favorites:state.favorites.includes(id)?state.favorites.filter(f=>f!==id):[...state.favorites,id]});}
  function openIO(mode:"import"|"export"){
    setIo(mode);setJson(mode==="export"?(corrupt.current?localStorage.getItem(LIBRARY_KEY)||"":JSON.stringify(state,null,2)):"");setNotice("");
  }
  function download(){
    const url=URL.createObjectURL(new Blob([json],{type:"application/json;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="NYAWORKS-expressions.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function importJSON(){try{if(commit(mergeLibrary(state,parseLibrary(json))))setIo(null);}catch{setNotice(t("libraryInvalid"));}}
  function run(op:UtilityRequest["op"]){
    onRun({op,token,scope:review.scope,picks:allowed,...(library?{...(builtin?{template:builtin.id}:{code:draft.code,expectedType:draft.type}),overwrite:consent}:{}),...(bake?{start:Number(start),end:Number(end),step:Number(step)}:{})});
  }
  const primaryLabel=library?keyframeText.apply[locale]:repair?t("repair"):bake?t("bake"):t("scan");
  const options=["any","scalar","vector","color","text","path"] as const;
  const needle=query.trim().toLowerCase();
  const builtins=tab==="mine"?[]:builtinLibrary.filter(e=>(tab!=="favorites"||state.favorites.includes(e.id)) && [e.name[locale],e.tags,t(e.requirements)].join(" ").toLowerCase().includes(needle));
  const customs=tab==="builtin"?[]:state.entries.filter(e=>(tab!=="favorites"||state.favorites.includes(e.id)) && [e.name,e.description,e.tags].join(" ").toLowerCase().includes(needle));
  function switchTab(next:"builtin"|"mine"|"favorites"){
    setTab(next);setQuery("");setConsent(false);setDeleteConsent(false);setNotice("");setEditing(false);
    const candidates=next==="builtin"?builtinLibrary.map(e=>e.id):next==="favorites"?[...builtinLibrary.filter(e=>state.favorites.includes(e.id)).map(e=>e.id),...state.entries.filter(e=>state.favorites.includes(e.id)).map(e=>e.id)]:state.entries.map(e=>e.id);
    const nextId=candidates[0]||"";
    setSelected(nextId);
    const entry=state.entries.find(e=>e.id===nextId);
    if(entry)setDraft({...entry});
  }
  return <AppDialog className="layer-options expression-utilities" title={utilityLabels[key][locale]}
    headerAction={<span>{library?<BookOpen size={18}/>:<>{rows.length} · {review.compName}</>}</span>}
    actionHint={library?<div className="eu-hint" data-ready={valid} role="status">{applicationHint()}</div>:undefined}
    onClose={onClose} tertiaryAction={key==="locateExpressions" || (library && !syncFailed)?undefined:{label:t("scan"),disabled:pending,onClick:()=>onRun({op:"scan",scope:review.scope})}}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:primaryLabel,disabled:pending || (key!=="locateExpressions" && !valid),onClick:()=>key==="locateExpressions"?onRun({op:"scan",scope:review.scope}):run(library?"apply":repair?"repair":"bake")}}>
    <fieldset disabled={pending}>
    {library?<>
      <div className="eu-tabs">{(["builtin","mine","favorites"] as const).map(id=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>switchTab(id)}>{t(id)}</button>)}<button type="button" aria-label={t("newEntry")} onClick={create}><Plus/></button></div>
      <input type="search" value={query} aria-label={t("search")} placeholder={t("search")} onChange={e=>setQuery(e.target.value)}/>
      <div className="eu-catalog">{[...builtins.map(e=>({id:e.id,name:e.name[locale]})),...customs].map(e=><div key={e.id} data-selected={selected===e.id}>
        <button type="button" aria-pressed={selected===e.id} title={e.name} onClick={()=>choose(e.id)}><span>{e.name}</span></button>
        <button type="button" aria-label={t("favorites")+" · "+e.name} aria-pressed={state.favorites.includes(e.id)} onClick={()=>toggleFavorite(e.id)}><Star weight={state.favorites.includes(e.id)?"fill":"regular"}/></button>
      </div>)}</div>
      <div className="eu-editor">
        {builtin?<><div className="eu-editor-heading"><strong>{currentName}</strong><span>{t(builtin.type)}</span></div><p>{t(builtin.requirements)}</p><small>{t("sampleCode")}</small><pre>{builtin.code}</pre><button type="button" onClick={duplicate}>{t("duplicate")}</button></>:
          custom||editing?<><label>{t("name")}<input aria-label={t("name")} value={draft.name} maxLength={100} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
          <label>{t("description")}<input aria-label={t("description")} value={draft.description} maxLength={2000} onChange={e=>setDraft({...draft,description:e.target.value})}/></label>
          <label>{t("tags")}<input aria-label={t("tags")} value={draft.tags} maxLength={500} onChange={e=>setDraft({...draft,tags:e.target.value})}/></label>
          <SettingSelect value={draft.type} ariaLabel={t("type")} options={options.map(id=>({value:id,label:t(id)}))} onChange={type=>setDraft({...draft,type})}/>
          <label>{t("code")}<textarea aria-label={t("code")} value={draft.code} maxLength={100000} spellCheck={false} onChange={e=>{setDraft({...draft,code:e.target.value});setConsent(false);}}/></label>
          <div className="eu-inline"><button type="button" onClick={save} disabled={!draft.name.trim()||!draft.code.trim()}>{t("save")}</button><button type="button" onClick={duplicate}>{t("duplicate")}</button>{custom&&<button type="button" onClick={()=>{if(!deleteConsent){setDeleteConsent(true);return;}if(commit({...state,entries:state.entries.filter(e=>e.id!==custom.id),favorites:state.favorites.filter(id=>id!==custom.id)}))create();}}>{t(deleteConsent?"deleteConfirm":"remove")}</button>}</div>
          <small>{t("fullSource")}</small></>:<p className="eu-empty">{t("selectEntry")}</p>}
      </div>
      <div className="eu-inline eu-file-actions"><button type="button" onClick={source} disabled={sources.length!==1}>{t("source")}</button><button type="button" onClick={()=>openIO("import")}><UploadSimple/>{t("import")}</button><button type="button" onClick={()=>openIO("export")}><DownloadSimple/>{t("export")}</button></div>
      {io&&<section className="eu-io"><small>{t("jsonHelp")}</small><textarea aria-label="JSON" value={json} spellCheck={false} onChange={e=>setJson(e.target.value)}/><div className="eu-inline"><button type="button" onClick={()=>setIo(null)}>{keyframeText.close[locale]}</button><button type="button" onClick={io==="import"?importJSON:download}>{t(io)}</button></div></section>}
      {visibleTargets.length>0&&<details className="eu-targets" open><summary>{review.layerOnly?t("autoTarget"):t("targets")} · {allowed.length} / {visibleTargets.length}</summary>
        {visibleTargets.map(({row,i})=><label key={i} className="eu-target">
          <input type="checkbox" checked={picks.includes(i)&&canPick(row)} disabled={!canPick(row)} onChange={()=>{setPicks(picks.includes(i)?picks.filter(k=>k!==i):[...picks,i].sort((a,b)=>a-b));setConsent(false);}}/>
          <span>#{row.index} {row.name}<small>{row.property} · {row.type in utilityText?t(row.type as keyof typeof utilityText):row.type}</small>
          {!canPick(row)&&visibleTargets.length>1&&<small className="eu-error">{mismatch(row)}</small>}</span>
          <b>{!canPick(row)||row.code&&!consent?<Warning/>:<CheckCircle/>}</b>
        </label>)}
      </details>}
      {sources.some(canPick)&&<label className="eu-check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("overwrite")}</label>}
    </>:<>
      <div className="eu-tabs">{(["selection","comp"] as const).map(scope=><button type="button" key={scope} aria-pressed={review.scope===scope} onClick={()=>onRun({op:"scan",scope})}>{t(scope)}</button>)}</div>
      {bake&&<><div className="eu-range">{([t("start"),t("end"),t("step")] as const).map((label,i)=><label key={i}>{label}<input type="number" min={i===2?1:0} max={i===2?undefined:review.maxFrame} step={1} value={[start,end,step][i]} onChange={e=>[setStart,setEnd,setStep][i](e.target.value)}/></label>)}</div><small className={validRange && sampleCount<=10000?"":"eu-error"}>{validRange?sampleCount+" · "+t("limit"):t("range")+" (0–"+review.maxFrame+")"}</small></>}
      {!rows.length&&<p className="eu-empty">{t("empty")}</p>}
      <div className="eu-results">{rows.map((row,i)=><section key={i}>
        <div className="eu-result-heading">{key!=="locateExpressions"&&<input type="checkbox" aria-label={row.name+" · "+row.property} checked={picks.includes(i)} disabled={!canPick(row)} onChange={()=>{setPicks(picks.includes(i)?picks.filter(k=>k!==i):[...picks,i].sort((a,b)=>a-b));setConsent(false);}}/>}<strong>#{row.index}　{row.name}</strong>{!bake&&<button type="button" onClick={()=>onRun({op:"locate",token,picks:[i]})} disabled={row.locked}>{t("locate")}</button>}</div>
        <small className="eu-property">{row.property}</small>
        {row.error&&<p className="eu-error">{row.error}</p>}
        {row.status==="repaired"&&!row.enabled&&<small>{t("inactive")}</small>}{row.status&&<b role="status">{t(row.status as keyof typeof utilityText)}</b>}
        {repair?<><p>{row.rule.split(" ").map(rule=>rule in utilityText?t(rule as keyof typeof utilityText):rule).join(" · ")}</p>{row.candidate&&<details open><summary>{t("after")}</summary><small>{t("before")}</small><pre>{row.code}</pre><small>{t("after")}</small><pre className="eu-after">{row.candidate}</pre></details>}</>:!row.enabled&&<p>{t("inactive")}</p>}
      </section>)}</div>
      {repair&&rows.some(r=>r.candidate)&&<label className="eu-check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t("review")}</label>}
      {bake?<><p>{t("bakeHelp")}</p><button type="button" disabled={!review.recoverable} onClick={()=>run("restore")}>{t("restore")} · {review.recoverable}</button></>:<><small>{t("samples")}　{review.sampleTimes?.map(s=>Number(s.toFixed(3))).join(" · ")}</small><p>{t("sampleHelp")}</p></>}
    </>}
    {storageError&&<p role="alert" className="eu-error">{storageError}</p>}
    {(notice||(review.notice&&(!repair||review.notice==="partial")))&&<p role="status" className="eu-notice">{notice||t(review.notice as keyof typeof utilityText)}</p>}

    </fieldset>
  </AppDialog>;
}
