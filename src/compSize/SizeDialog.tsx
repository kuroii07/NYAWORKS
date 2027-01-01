import {useCompositionSelection} from "../components/useCompositionSelection";
import {useMatch} from "./Match";
import {useOptions} from "./Options";
import {useTiming,type TimingKey} from "./Timing";
import type {TimingRequest} from "../actions/compositions";
import {SettingSelect} from "../components/SettingSelect";
import {Clock,FilmStrip,FrameCorners,X,ArrowsOut} from "@phosphor-icons/react";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {loadPreviewFrame} from "../autoCrop/model";
import {useEffect,useState} from "react";
import {ArrowClockwise,ArrowsLeftRight,Check,ImageSquare,LinkBreak,LinkSimple,SlidersHorizontal} from "@phosphor-icons/react";
import {AppDialog} from "../components/AppDialog";
import {useLanguage} from "../i18n/LanguageProvider";
import {compLabels,compText} from "../i18n/compositions";
import {selectionLocale} from "../i18n/selection";
import {cropText} from "../autoCrop/copy";
import {sizeText} from "./copy";
import {catalog,common,readPresets,storageKey,type Preferences,type Preset} from "./presets";
import {AddPreset,PresetManager,PresetPager} from "./PresetManager";
import {keyOf,placement,validSize,
  type OptionsRequest,type Mode,type Size,type SizeRequest,type SizeReview,type Spec} from "./model";
import "./size.css";

const messages={...compText,frame:cropText.frame,render:cropText.render,preview:cropText.preview,...sizeText,close:cropText.close,refresh:cropText.refresh};
type Tab="compSize"|"compOptions"|TimingKey;
export type SizeSession=SizeReview & {entry:Tab;empty?:boolean;applied?:{key:Tab;name:string;count:number};needsRefresh?:boolean};
type Props={review:SizeSession;pending:boolean;close:()=>void;refresh:(tab:Tab,selection?:string)=>void;submit:(tab:Tab,r:SizeRequest|TimingRequest|OptionsRequest)=>void};
type Choice=Size & {id?:string};
const dimensions=(s:Size)=>s.width+" × "+s.height;
const same=(a:Size,b:Size)=>keyOf(a)===keyOf(b);
const positions=["top","center","bottom","left","center","right"] as const;

export function SizeDialog({review,pending,close,refresh,submit}:Props){
  const service=useActionService();
  const [frames,setFrames]=useState<Record<number,string>>({}),[loading,wait]=useState(false),[failure,warn]=useState("");
  const locale=selectionLocale(useLanguage().languageId);
  const t=(key:keyof typeof messages)=>messages[key][locale];
  const [tab,switchTo]=useState<Tab>(review.entry);
  useCompositionSelection(tab,review.selection,pending || loading,next=>refresh(tab,next));
  const fps=useTiming(review,"compFps",locale,tab==="compFps");
  const duration=useTiming(review,"compDuration",locale,tab==="compDuration");
  const options=useOptions(review,locale);
  const [matching,setMatching]=useState(false);
  const match=useMatch(review,locale,matching && tab==="compOptions");
  const timing=tab==="compFps"?fps:tab==="compDuration"?duration:null;
  const form=match || (tab==="compOptions"?options:timing);
  const [guide,setGuide]=useState("both"),[zoom,enlarge]=useState(false);
  const [edges,setEdges]=useState([8,10,8,14]);
  const [prefs,setPrefs]=useState(readPresets);
  const [sourceId,select]=useState(review.rows[0].id);
  const [dismissed,dismiss]=useState("");
  const [mode,setMode]=useState<Mode>("fit"),[anchor,align]=useState(4);
  const [original,overwrite]=useState(false),[multi,batch]=useState(false);
  const [manager,manage]=useState<"list"|"quick"|null>(null);
  const [pageKey,go]=useState("common:0");
  const {pages,byId}=catalog(prefs,locale);
  const page=pages.find(p=>p.key===pageKey) || pages[0];
  const [ratio,lock]=useState(0);
  const rows=review.rows,index=Math.max(0,rows.findIndex(r=>r.id===sourceId)),row=rows[index],blocked=rows.find(r=>r.blocked);
  // A new token renews host validation without remounting the form. Only copies can reuse a snapshot.
  useEffect(()=>{
    warn("");
    if(review.applied?.key!=="compSize" || original)setFrames({});
    if(!review.applied)overwrite(false);
  },[review]);
  const initial=common[rows[0].width>rows[0].height?1:0];
  const [fields,update]=useState([String(initial.width),String(initial.height)]);
  const [activeId,activate]=useState<string|undefined>(initial.id);
  const [others,setOthers]=useState<Choice[]>([]);
  const size={width:Number(fields[0]),height:Number(fields[1]),id:activeId},valid=validSize(size);
  function spec(s:Choice):Spec{
    const p=s.id?byId.get(s.id):undefined;
    const named=p && same(s,p) && (p.user || p.group==="domestic" || p.group==="overseas");
    const label=named?p.label.replace(/:/g,"∶"):t(s.width===s.height?"square":s.width>s.height?"landscape":"portrait");
    return {width:s.width,height:s.height,label};
  }
  const choices=[size,...others.filter(p=>!same(size,p))];
  const sizes=choices.map(spec),count=rows.length*sizes.length;
  const identity=(s:Choice)=>s.id && byId.has(s.id)?s.id:keyOf(s);
  const matches=(s:Choice,p:Choice)=>same(s,p) && identity(s)===identity(p);
  const hidden=choices.filter(s=>!page.items.some(p=>matches(s,p)));
  const preview=placement(row,size,mode,anchor);
  const clipped=preview.width>size.width+.001 || preview.height>size.height+.001;
  const space=preview.width<size.width-.001 || preview.height<size.height-.001;
  const unchanged=original && same(row,size);
  const applied=review.token!==dismissed && review.applied?.key===tab && review.applied;
  const completed=applied && (original?t("edited")+" · "+dimensions(row):t("created")+" × "+applied.count+(applied.name?" · "+applied.name:""));
  const error=review.needsRefresh?t("refresh"):blocked?blocked.name+" · "+t(blocked.blocked==="size3d"?"size3d":"sizeExpression"):
    !valid?t("invalid"):unchanged?t("same"):"";
  function savePresets(next:Preferences,selected?:Preset){
    localStorage.setItem(storageKey,JSON.stringify(next));setPrefs(next);
    const updated=catalog(next,locale).pages;
    if(selected){
      go(updated.find(p=>p.group===selected.group && p.items.some(s=>s.id===selected.id))!.key);
      if(multi)setOthers(choices.filter(c=>validSize(c) && c.id!==selected.id && !same(c,selected)));
      setSize(selected);manage(null);
    }else if(!updated.some(p=>p.key===pageKey))go(updated.filter(p=>p.group===page.group).pop()?.key || "custom:0");
  }
  function setSize(s:Choice){
    activate(s.id);
    update([String(s.width),String(s.height)]);
    if(ratio)lock(s.width/s.height);
  }
  function choose(p:Choice){
    if(multi)setOthers(choices.filter(s=>validSize(s) && !same(s,p)));
    setSize(p);
  }
  function toggle(p:Choice){
    const kept=choices.filter(s=>!matches(s,p));
    if(kept.length===choices.length)choose(p);
    else if(kept.length){setSize(kept[0]);setOthers(kept.slice(1));}
  }
  function input(i:number){
    const label=t(i?"height":"width");
    return <input type="number" min="4" max="30000" step="1" aria-label={label} title={label+" · px"} value={fields[i]}
      onFocus={e=>e.currentTarget.select()} onChange={e=>{
        const next=fields.slice(),v=e.target.value;next[i]=v;
        if(ratio && Number(v)>0)next[1-i]=String(Math.round(Number(v)*(i?ratio:1/ratio)));
        activate(undefined);update(next);
      }}/>;
  }
  async function readFrame(){
    if(loading || pending)return;
    wait(true);warn("");
    try{
      const result=await service.run(compId("compSize"),{composition:{op:"sizeFrame",index,token:review.token}});
      if(!result.success){warn(t(result.error?.code==="stale"?"stale":"render"));return;}
      const img=await loadPreviewFrame((result.data as {path:string}).path);
      const canvas=document.createElement("canvas"),f=Math.min(1,640/Math.max(img.width,img.height));
      canvas.width=Math.max(1,Math.round(img.width*f));canvas.height=Math.max(1,Math.round(img.height*f));
      canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
      setFrames({...frames,[index]:canvas.toDataURL()});
    }catch{warn(t("render"));}
    finally{
      try{await service.run(compId("compSize"),{composition:{op:"clear"}});}catch{warn(t("render"));}finally{wait(false);}
    }
  }
  function apply(){
    if(!error && !pending && !loading){
      dismiss(review.token);
      submit("compSize",{op:"resize",token:review.token,sizes,anchor,mode,original});
    }
  }
  const suggestion=row.name+"_"+sizes[0].label+"_"+keyOf(size);
  const displayRatio=+(size.width*row.par/size.height).toFixed(3);
  if(manager)return <PresetManager {...{prefs,pages,page,go,locale,size}} quick={manager==="quick"} close={()=>manage(null)} save={savePresets}/>;
  if(review.empty)return <AppDialog className="layer-options sz-dialog" title={t("settings")} onClose={close}
    headerAction={<button disabled={pending} onClick={()=>refresh(tab)} aria-label={t("refresh")}><ArrowClockwise size={16}/></button>}
    primaryAction={{label:t("close"),onClick:close,disabled:pending}}>
    <div className="sz-warn" role="status">{t("projectSelection")}</div>
  </AppDialog>;
  const safety=<>
    <div className="sz-line ct-safe"><span>{t("safe")}</span>
      <SettingSelect ariaLabel={t("safe")} value={guide} onChange={setGuide}
        options={(["off","action","titleSafe","both","shortVideo","custom"] as const).map(value=>({value,label:t(value)}))}/>
      {!zoom&&<button disabled={!valid} onClick={()=>enlarge(true)}><ArrowsOut size={14}/>{t("zoom")}</button>}
    </div>
    {guide==="custom" && <div className="ct-grid ct-edges">{(["left","top","right","bottom"] as const).map((k,i)=>
      <label key={k}>{t(k)} %<input type="number" min="0" max="45" value={edges[i]} onFocus={e=>e.currentTarget.select()}
        onChange={e=>setEdges(edges.map((x,j)=>j===i?Math.min(45,Math.max(0,+e.target.value)):x))}/></label>)}</div>}
  </>;
  const diagram=valid && <Diagram image={frames[index]} size={size} par={row.par} preview={preview} guide={guide} edges={edges} zoom={zoom}/>;
  const busy=pending || loading;
  const exit=()=>{if(!busy){if(zoom)enlarge(false);else if(timing?.editing)timing.cancel();else close();}};
  if(zoom)return <AppDialog className="layer-options sz-dialog ct-zoom" title={dimensions(size)} closeOnBackdrop={false}
    onClose={exit} primaryAction={{label:t("close"),onClick:exit,disabled:busy}}>
    {diagram}{safety}
    {!frames[index]&&<button disabled={busy} onClick={readFrame}>{loading?"…":t("preview")}</button>}
    {failure&&<div className="sz-warn">{failure}</div>}
  </AppDialog>;
  const tabs=[["compSize",t("sizeTab"),FrameCorners],["compFps",t("rate"),FilmStrip],["compDuration",t("duration"),Clock],["compOptions",t("optionTab"),SlidersHorizontal]] as const;
  return <AppDialog className={"layer-options sz-dialog"+(match?" co-dialog cm-dialog":tab==="compOptions"?" co-dialog":"")} title={t("settings")} closeOnBackdrop={false}
    headerAction={<><button disabled={busy} onClick={()=>refresh(tab)} title={t("refresh")} aria-label={t("refresh")}><ArrowClockwise size={16}/></button>
      <button disabled={busy} onClick={exit} aria-label={t("close")}><X size={15}/></button></>}
    onClose={exit}
    primaryAction={form?{label:form.label,disabled:busy||form.disabled,onClick:()=>{if(!busy&&!form.disabled){dismiss(review.token);submit(tab,form.request);}}}:
      {label:original?t("original"):t("create")+" × "+count,onClick:apply,disabled:busy || !!error}}
    secondaryAction={{label:t("close"),onClick:exit,disabled:busy}}>
    <div className="ct-tabs">{tabs.map(([key,label,Icon])=><button key={key} disabled={busy} aria-pressed={!match && tab===key}
      onClick={()=>{setMatching(false);switchTo(key);dismiss(review.token);}}><Icon size={15}/>{label}</button>)}
      <button disabled={busy} data-match-tab aria-pressed={!!match}
        onClick={()=>{setMatching(true);switchTo("compOptions");dismiss(review.token);}}><ArrowsLeftRight size={15}/>{t("matchTab")}</button>
    </div>
    <fieldset disabled={pending || loading} onClick={()=>dismiss(review.token)} onChange={()=>dismiss(review.token)}>
      {!match && <><div className="sz-line sz-source"><b title={row.name}>{row.name}</b><span>{dimensions(row)} · {+(1/row.frame).toFixed(3)} FPS · {+Number(row.seconds).toFixed(4)} s</span></div>
      {rows.length>1 && <div className="sz-sources">{rows.map((r,i)=>
        <button key={r.id} aria-pressed={i===index} onClick={()=>{select(r.id);warn("");}}>{r.name}</button>)}</div>}</>}
      {review.skipped>0 && <div className="sz-warn">{t("skipped")} × {review.skipped}</div>}
      {form?<>{form.body}
        {review.needsRefresh?<div className="sz-warn">{t("refresh")}</div>:applied&&<strong role="status">{t("applied")} · {match?t("matchApply"):compLabels[tab][locale]} × {applied.count}</strong>}
      </>:<>
      <div className="sz-stage">
        {diagram}
        <div className="sz-aside">
          <span>{t(frames[index]?"frame":"diagram")}</span>
          <strong>{valid?+(preview.scale*100).toFixed(2)+"%":"—"}</strong>
          {valid && <span>{[clipped?t("crop"):"",space?t("space"):""].filter(Boolean).join(" · ")}</span>}
          {valid && row.par!==1 && <small>{t("display")} {displayRatio}∶1</small>}
          {!frames[index] && <button className="sz-read" title={t("frame")} onClick={readFrame}>{loading?"…":t("preview")}</button>}
        </div>
        <div className="sz-anchor" role="group" aria-label={t("anchor")}>
          {Array.from({length:9},(_,n)=>{
            const label=t(positions[Math.floor(n/3)])+" · "+t(positions[3+n%3]);
            return <button key={n} aria-pressed={anchor===n} title={label} aria-label={label} onClick={()=>align(n)}><i/></button>;
          })}
        </div>
      </div>
      {safety}
      {failure && <div role="alert" className="sz-warn">{failure}</div>}
      <div className="sz-modes">{(["fit","fill","canvas"] as const).map(m=>
        <button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{t(m)}</button>)}</div>
      <div className="sz-line sz-heading">
        <b>{t("preset")}</b>
        <button aria-pressed={multi} onClick={()=>{batch(!multi);setOthers([]);overwrite(false);}}>{t("multi")}</button>
        <AddPreset locale={locale} open={()=>manage("quick")}/>
        <button aria-label={t("manage")} title={t("manage")} onClick={()=>manage("list")}><SlidersHorizontal size={15}/></button>
      </div>
      <div className="sz-presets">{page.items.map(p=>{
        const selected=choices.some(s=>matches(s,p)),active=matches(size,p),value=dimensions(p);
        const f=18/Math.max(p.width,p.height);
        return <div key={p.id} className="sz-card" data-multi={multi} data-active={active}>
          <button className="sz-pick" title={p.label+" · "+value} aria-pressed={selected} onClick={()=>choose(p)}>
            <span>{!multi && <i style={{width:Math.max(3,Math.round(f*p.width)),height:Math.max(3,Math.round(f*p.height))}}/>}<b>{p.label}</b></span>
            <small>{value}</small>
          </button>
          {multi && <button role="checkbox" aria-checked={selected} aria-label={p.label} disabled={selected && sizes.length===1}
            onClick={()=>toggle(p)}>{selected && <Check weight="bold" size={12}/>}</button>}
        </div>;
      })}
      {!page.items.length && <button className="sz-empty" onClick={()=>manage("quick")}>＋ {t("add")}</button>}
      </div>
      <PresetPager {...{pages,page,locale,go}}/>
      {multi && hidden.length>0 && <div className="sz-sources">
        {hidden.map(s=><button key={keyOf(s)} disabled={choices.length===1} onClick={()=>toggle(s)}>{dimensions(s)}{choices.length>1?" ×":""}</button>)}
      </div>}
      {multi && (page.group==="domestic" || page.group==="overseas") && <div className="sz-name">{t("dedup")}</div>}
      <div className="sz-line sz-fields">
        {input(0)}
        <button title={t("swap")} aria-label={t("swap")} disabled={!valid} onClick={()=>setSize({width:size.height,height:size.width})}><ArrowsLeftRight size={15}/></button>
        {input(1)}
        <button title={t("lock")} aria-label={t("lock")} aria-pressed={!!ratio} disabled={!valid && !ratio} onClick={()=>lock(ratio?0:size.width/size.height)}>
          {ratio?<LinkSimple size={15}/>:<LinkBreak size={15}/>}</button>
        {review.media && <button aria-label={t("media")} title={t("media")+" · "+dimensions(review.media)} onClick={()=>setSize(review.media!)}><ImageSquare size={15}/></button>}
      </div>
      {rows.length===1 && !multi && <label className="sz-edit"><input type="checkbox" checked={original} onChange={e=>overwrite(e.target.checked)}/>{t("original")}
        {original && <span className="sz-warn">{t("refs")} × {row.refs}</span>}</label>}
      {completed?<div role="status" className="sz-name" title={completed}><strong>{completed}</strong></div>:
        error?<div role="alert" className="sz-warn">{error}</div>:!original &&
        <div className="sz-name" title={suggestion}>{count>1 && <strong>{rows.length} × {sizes.length} = {count}　</strong>}{suggestion}</div>}
      </>}
    </fieldset>
  </AppDialog>;
}

function Diagram({image,size,par,preview:p,guide,edges,zoom}:{guide:string;edges:number[];zoom:boolean;image?:string;size:Size;par:number;preview:ReturnType<typeof placement>}){
  // The dashed source outline also shows how much lies beyond the destination.
  const w=size.width*par,h=size.height,x=p.x*par,y=p.y,sw=p.width*par,sh=p.height;
  const factor=Math.min(145/w,100/h,206/Math.max(sw,w),114/Math.max(sh,h));
  const left=(206-w*factor)/2,top=(114-h*factor)/2;
  const frame={x:left,y:top,width:w*factor,height:h*factor};
  const src={x:left+x*factor,y:top+y*factor,width:sw*factor,height:sh*factor};
  function line([l,t,r,b]:number[],color:string,dash?:string){
    return <rect x={frame.x+frame.width*l/100} y={frame.y+frame.height*t/100} width={frame.width*(100-l-r)/100}
      height={frame.height*(100-t-b)/100} fill="none" vectorEffect="non-scaling-stroke" stroke={color} strokeDasharray={dash}
      className="sz-safe-guide"/>;
  }
  return <svg viewBox={zoom?[frame.x,frame.y,frame.width,frame.height].join(" "):"0 0 206 114"} aria-hidden="true">
    <defs><clipPath id="sz-frame"><rect {...frame}/></clipPath></defs>
    <rect {...frame} fill="var(--nw-surface-strong)"/>
    <rect {...src} fill="var(--nw-accent-soft)" stroke="var(--nw-text-dim)" strokeDasharray="3 3"/>
    <g clipPath="url(#sz-frame)">
      {image?<image {...src} href={image} preserveAspectRatio="none"/>:<svg {...src} viewBox="0 0 160 90" preserveAspectRatio="none">
        <rect width="160" height="90" fill="var(--nw-accent)" opacity=".23"/>
        <circle cx="114" cy="25" r="11" fill="var(--nw-accent-bright)"/>
        <path d="M0 70 52 19 110 83 142 51 160 72V90H0Z" fill="var(--nw-accent)" opacity=".55"/>
        <path d="M0 90 33 56 60 79 95 45 141 90Z" fill="var(--nw-accent)"/>
      </svg>}
      {(guide==="action"||guide==="both")&&line([5,5,5,5],"#62ffeb","3 2")}
      {(guide==="titleSafe"||guide==="both")&&line([10,10,10,10],"white")}
      {guide==="shortVideo"&&line([7,12,19,24],"#62ffeb")}
      {guide==="custom"&&line(edges,"white")}
    </g>
    <rect {...frame} vectorEffect="non-scaling-stroke" fill="none" strokeWidth="1.6" stroke="var(--nw-accent-bright)"/>
  </svg>;
}
