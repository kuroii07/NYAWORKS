import {useEffect,useState} from "react";
import {ArrowRight,Plus,SlidersHorizontal,Trash} from "@phosphor-icons/react";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {nextFrames,type Nested,type TimingRequest} from "../actions/compositions";
import {compText} from "../i18n/compositions";
import {sizeText} from "./copy";
import type {Locale} from "./presets";
import type {SizeSession} from "./SizeDialog";

export type TimingKey="compFps"|"compDuration";
const defaults={fps:[8,12,15,23.976,24,25,29.97,30,48,50,59.94,60],seconds:[1,2,5,10,15,30,60,120],frames:[1,2,5,10,12,15,24,25,30,60]};
type Unit=keyof typeof defaults;
const valid=(u:Unit,n:number)=>Number.isFinite(n) && (u==="fps"?n>=1 && n<=99:u==="frames"?Number.isSafeInteger(n)&&n>=1&&n<=1069200:n>0&&n<=10800);
const storage=(u:Unit)=>"nyaworks.compTiming.v1."+u;
function read(u:Unit):number[]{
  try{
    const data=JSON.parse(localStorage.getItem(storage(u))||"null");
    if(Array.isArray(data) && data.every(n=>valid(u,n)))return [...new Set<number>(data)];
  }catch{}
  return defaults[u];
}
import {cropText} from "../autoCrop/copy";
const fmt=(n:number)=>String(+n.toFixed(5));
const messages={close:cropText.close,...compText,...sizeText};
export function useTiming(review:SizeSession,key:TimingKey,locale:Locale,active:boolean){
  const t=(k:keyof typeof messages)=>messages[k][locale];
  const service=useActionService(),fps=key==="compFps",first=review.rows[0];
  const [value,setValue]=useState(()=>fps?"30":review.rows.every(r=>r.seconds===first.seconds)?fmt(first.seconds):"");
  const [mode,setMode]=useState<"set"|"add">("set"),[minus,subtract]=useState(false);
  const [unit,setUnit]=useState<"seconds"|"frames">("seconds");
  const [sync,setSync]=useState(false),[tree,store]=useState<Nested>(),[error,warn]=useState("");
  const [editing,edit]=useState<"add"|"list"|null>(null),[draft,type]=useState("");
  const [values,save]=useState(()=>({fps:read("fps"),seconds:read("seconds"),frames:read("frames")}));
  const u:Unit=fps?"fps":unit,items=values[u],suffix=fps?"FPS":t(unit);
  function persist(list:number[]){
    try{localStorage.setItem(storage(u),JSON.stringify(list));save({...values,[u]:list});return true;}
    catch{warn(t("failed"));return false;}
  }
  useEffect(()=>{if(!review.applied)setSync(false);warn("");},[review]);
  const included=sync && tree?.token===review.token?tree:undefined;
  useEffect(()=>{
    if(!sync || !active || included || review.needsRefresh)return;
    let live=true;
    service.run(compId(key),{composition:{op:"nested",token:review.token}}).then(result=>{
      if(!live)return;
      if(result.success)store(result.data as Nested);
      else warn(t(result.error?.code==="stale"?"stale":"failed"));
    }).catch(()=>{if(live)warn(t("failed"));});
    return ()=>{live=false;};
  },[active,review,key,sync,included,service]);
  if(!active)return null;
  const amount=Number(value)*(mode==="add" && minus?-1:1);
  const rows=[...review.rows,...(included?.rows||[])];
  const preview=rows.map(row=>{
    const frames=fps?Math.round(row.seconds*amount):nextFrames(row,mode,unit,amount);
    const end=fps?row.seconds:frames*row.frame;
    const affected=end<row.seconds-row.frame/100?row.layers.filter(l=>l.end>end+row.frame/100):[];
    return {row,frames,end,affected,changed:fps?Math.abs(1/row.frame-amount)>=.00005:Math.abs(end-row.seconds)>row.frame/100};
  });
  const changes=preview.filter(p=>p.changed).length;
  const problem=!valid(u,Number(value))?t(fps?"fpsRange":"range"):
    preview.some(p=>fps?p.end*amount<.999999:p.frames<1||p.end>10800.000001)?t(fps?"tooShort":"range"):"";
  const request:TimingRequest={token:review.token,amount,...(sync?{sync:true}:{}),...(fps?{op:"fps" as const}:{op:"apply" as const,mode,unit})};
  function switchUnit(to:typeof unit){
    if(unit===to)return;
    if(value)setValue(to==="frames"?String(Math.round(+value/first.frame)):fmt(+value*first.frame));
    setUnit(to);
  }
  const canAdd=valid(u,+draft)&&!items.includes(+draft);
  const groups=<div className="sz-line sz-heading"><b>{t("presets")} · {suffix}</b>
    <button title={t("add")} aria-label={t("add")} onClick={()=>{type(value);edit("add");}}><Plus size={14}/></button>
    <button title={t("manage")} aria-label={t("manage")} onClick={()=>edit("list")}><SlidersHorizontal size={15}/></button></div>;
  const body=<div className="ct-content">
    <div className="ct-review">{preview.map(({row,end,frames,affected},i)=><div key={row.id} className="comp-row ct-row">
      {rows.length>1&&<b>{i>=review.rows.length?"↳ ":""}{row.name}</b>}
      <div className="ct-delta">
        <div>{t("before")}<strong>{fps?fmt(1/row.frame)+" FPS":fmt(row.seconds)+" s"}</strong>{Math.round(row.seconds/row.frame)} f</div>
        <ArrowRight size={16}/>
        <div>{t("after")}<strong>{problem?"—":fps?fmt(amount)+" FPS":fmt(end)+" s"}</strong>{!problem&&frames+" f"}</div>
      </div>
      {!problem && affected.length>0&&<details className="comp-warning sz-warn"><summary>{t("affected")} × {affected.length}</summary>
        {affected.map(l=><div key={l.index}>#{l.index}　{l.name} · {fmt(l.end)} s</div>)}</details>}
    </div>)}</div>
    {!fps&&<div className="ct-pair"><button aria-pressed={mode==="set"} onClick={()=>setMode("set")}>{t("specify")}</button>
      <button aria-pressed={mode==="add"} onClick={()=>setMode("add")}>{t("offset")}</button></div>}
    <div className="comp-params ct-input">
      {fps?<b>{t("goal")}</b>:mode==="add"&&<div className="ct-pair"><button aria-pressed={!minus} onClick={()=>subtract(false)}>{t("more")}</button>
        <button aria-pressed={minus} onClick={()=>subtract(true)}>{t("less")}</button></div>}
      <input type="number" step={u==="frames"?1:"any"} aria-label={suffix} value={value} onFocus={e=>e.currentTarget.select()} onChange={e=>setValue(e.target.value)}/>
      {fps?<span>FPS</span>:<div className="ct-pair">{(["seconds","frames"] as const).map(x=><button key={x} aria-pressed={unit===x} onClick={()=>switchUnit(x)}>{t(x)}</button>)}</div>}
    </div>
    {groups}
    {editing==="add"?<div className="ct-input"><input autoFocus aria-label={t("add")} type="number" step="any" value={draft} onFocus={e=>e.currentTarget.select()} onChange={e=>type(e.target.value)}/>
      <button disabled={!canAdd} onClick={()=>{if(persist([...items,+draft].sort((a,b)=>a-b))){setValue(draft);edit(null);}}}>{items.includes(+draft)?t("exists"):t("save")}</button>
      <button onClick={()=>edit(null)}>×</button></div>:<>
    <div className="ct-grid">{items.map(n=><button key={n} title={editing?t("remove")+" "+n:String(n)} aria-pressed={Number(value)===n} onClick={()=>editing?persist(items.filter(x=>x!==n)):setValue(String(n))}>{n}{editing&&<Trash size={12}/>}</button>)}</div>
    {editing&&<div className="ct-pair"><button onClick={()=>persist(defaults[u])}>{t("restore")}</button><button onClick={()=>edit(null)}>{t("close")}</button></div>}</>}
    <div className={problem?"sz-warn":"sz-name"}>{problem||t(fps?"keep":"noStretch")}</div>
    <label className="sz-edit"><input type="checkbox" checked={sync} onChange={e=>{warn("");setSync(e.target.checked);}}/>{t("sync")}{sync&&!included&&!error&&<span aria-busy="true">…</span>}</label>
    {error?<div className="sz-warn">{error}</div>:included&&<div className="sz-warn">{t("nested")+" × "+included.rows.length+" · "+t("outsideRefs")+" × "+included.shared}</div>}
  </div>;
  return {body,request,disabled:!!problem || !changes || !!editing || (sync&&!included) || !!review.needsRefresh,
    label:t(fps?"rateApply":"timeApply")+(rows.length>1?" × "+changes:""),editing,cancel:()=>edit(null)};
}
