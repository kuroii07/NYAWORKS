import {useCompositionSelection} from "../components/useCompositionSelection";
import {useEffect,useRef,useState} from "react";
import {ArrowClockwise,LinkSimple,LinkBreak,Eye} from "@phosphor-icons/react";
import {AppDialog} from "../components/AppDialog";
import {useToast} from "../notifications/ToastProvider";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compText} from "../i18n/compositions";
import {cropText} from "./copy";
import {cropReader,padded,type Snapshot,type Options,type CropRequest,type Measurement} from "./model";
import "./crop.css";

const messages={...compText,...cropText};
const defaults:Options={scope:"auto",range:"frame",shared:false};
const sides=["top","right","bottom","left"] as const;

export function AutoCrop({onClose}:{onClose:()=>void}){
  const {toast}=useToast();
  const service=useActionService(),locale=selectionLocale(useLanguage().languageId);
  const t=(key:string)=>Object.prototype.hasOwnProperty.call(messages,key)?messages[key as keyof typeof messages][locale]:messages.failed[locale];
  const [options,set]=useState(defaults);
  const [snapshot,show]=useState<Snapshot>(),[results,update]=useState<Measurement[]>([]);
  const [progress,report]=useState([0,0]),[index,select]=useState(0),[split,toggle]=useState(false);
  const [pads,change]=useState(["0","0","0","0"]),[status,say]=useState("");
  const [inspecting,setInspecting]=useState(true);
  const [busy,wait]=useState(false),[writing,write]=useState(false);
  const active=useRef(false),serial=useRef(Promise.resolve()),generation=useRef(0),saving=useRef(false);
  const current=useRef(snapshot);
  current.current=snapshot;
  const cache=useRef<{token:string;results:Measurement[]}>();
  async function call<T>(composition:CropRequest){
    const r=await service.run(compId("autoCrop"),{composition});
    if(!r.success || !r.data)throw Error(r.error?.code||"failed");
    return r.data as T;
  }
  // Opening, changing options and returning to the window only read selection metadata.
  // Rendering stays explicit even when the host selection changes.
  function inspect(opts:Options,reset=false){
    if(active.current)return;
    const id=++generation.current;
    // Preserve the previous layout until the replacement snapshot is ready.
    if(reset)setInspecting(true);
    serial.current=serial.current.then(async()=>{
      if(id!==generation.current)return;
      const s=await call<Snapshot>({...opts,op:"inspect"});
      if(id!==generation.current)return;
      show(old=>old?.token===s.token && old?.selection===s.selection?old:s);
      if(s.token!==current.current?.token || reset){
        select(0);say(s.reason);
        update(cache.current?.token===s.token?cache.current.results:[]);
      }
    }).catch(e=>{if(id===generation.current){say(e.message);show(undefined);update([]);}})
      .finally(()=>{if(id===generation.current)setInspecting(false);});
  }
  useEffect(()=>{
    const focus=()=>{if(!current.current?.selection)inspect(options);};
    inspect(options,true);
    window.addEventListener("focus",focus);
    return ()=>{generation.current++;window.removeEventListener("focus",focus);};
  },[options,service]);
  useCompositionSelection("autoCrop",snapshot?.selection,busy || inspecting,()=>inspect(options,true));
  function stop(){if(!saving.current)generation.current++;}
  const rows=snapshot?.rows||[],row=rows[index],result=results[index];
  const bad=pads.some(x=>!/^\d+$/.test(x)||Number(x)>30000);
  function layout(target:Snapshot["rows"],measurements:Measurement[]){
    const boxes=target.map((_,i)=>!bad && measurements[i]?.box?padded(measurements[i].box!,pads.map(Number)):null);
    const invalid=bad || boxes.some(b=>b && (b.width>30000 || b.height>30000));
    const rects=boxes.map((b,i)=>b && (b.x || b.y || b.width!==target[i].width || b.height!==target[i].height)?b:null);
    return {boxes,invalid,rects,count:rects.filter(Boolean).length};
  }
  const {boxes,invalid,count}=layout(rows,results),box=boxes[index];
  const full=options.range==="full";
  const animated=full || rows.some(r=>!r.staticContent);
  const available=!inspecting && rows.some(r=>!r.blocked) && !snapshot?.reason && !invalid;
  async function execute(apply:boolean){
    if(active.current || !available || !snapshot)return;
    active.current=true;
    const id=++generation.current,valid=()=>id===generation.current;
    wait(true);say("");report([0,0]);
    serial.current=serial.current.then(async()=>{
      const s=await call<Snapshot>({...options,op:"inspect"});
      if(!valid())return;
      if(s.token!==snapshot.token){
        show(s);select(0);update([]);say(s.reason||"stale");return;
      }
      let token=s.token;
      const cached=cache.current?.token===token?cache.current.results:null;
      const out:Measurement[]=cached||[];
      if(!cached){
        const total=s.rows.reduce((n,r)=>n+(r.blocked?0:r.frames),0);
        let scanned=0;
        report([0,total]);
        for(let i=0;i<s.rows.length && valid();i++){
          const target=s.rows[i];
          if(target.blocked){out.push({box:null,error:target.blocked});continue;}
          const measure=cropReader(target);
          let frame=0;
          try{
            while(frame<target.frames && valid()){
              try{
                const batch=await call<{token:string;paths:string[]}>({...options,op:"render",index:i,frame,token});
                token=batch.token;
                for(const path of batch.paths){
                  if(!valid())return;
                  out[i]=await measure(path);
                  if(!valid())return;
                  frame++;report([++scanned,total]);
                  if(total>1 && (frame===1 || frame===target.frames || frame%6===0))update(out.slice());
                }
              }finally{await call({op:"clear"});}
            }
          }catch(e){
            if(!(e instanceof Error) || e.message!=="render")throw e;
            out[i]={box:null,error:"render"};scanned+=target.frames-frame;
          }
        }
        if(!valid())return;
        if(!out.some(m=>m.error==="render"))cache.current={token,results:out};
        show({...s,token});update(out);
      }
      const next=layout(s.rows,out);
      if(!apply || out.some(m=>m.error==="render") || !next.count || next.invalid || !valid())return;
      saving.current=true;write(true);
      const r=await call<{count:number}>({...options,op:"crop",token,rects:next.rects});
      cache.current=undefined;
      toast.success(t("done")+" × "+r.count+(r.count<s.rows.length?" · "+t("skip")+" "+(s.rows.length-r.count):""));
      update([]);select(0);
      const fresh=await call<Snapshot>({...options,op:"inspect"});
      if(valid()){show(fresh);say(fresh.reason);}
    }).catch(e=>{
      if(valid()){say(e.message);update([]);cache.current=undefined;}
    }).finally(()=>{
      if(!valid()){say("stop");update([]);}
      active.current=false;saving.current=false;wait(false);write(false);
    });
  }
  function setPad(i:number,value:string){
    change(pads.map((old,j)=>!split || j===i?value:old));
  }
  function close(){
    if(saving.current)return;
    stop();
    void serial.current.then(onClose);
  }
  const scope=snapshot?.scope;
  const target=scope==="source"?"source":scope==="selected"?"selected":snapshot?.project?"files":"active";
  const extent=row&&box?{x:Math.min(0,box.x),y:Math.min(0,box.y),
    w:Math.max(row.width,box.x+box.width)-Math.min(0,box.x),
    h:Math.max(row.height,box.y+box.height)-Math.min(0,box.y)}:null;
  const renderFailed=results.some(m=>m.error==="render");
  const message=busy?(writing?t("apply"):t("progress"))+(progress[1]>1?" "+progress.join(" / "):""):
    status?t(status):invalid?t("invalid"):renderFailed?t("render"):row?.blocked?t(row.blocked):
    result&&!box?t("empty"):result&&!count?t("same"):"";
  const canCrop=available && !busy && !renderFailed && (!results.length || count>0);
  const padField=(k:typeof sides[number],i:number)=>
    <label key={k}>{split?t(k):t("pad")+" · px"}
      <input aria-label={t(split?k:"pad")} type="number" min={0} max={30000} value={pads[i]}
        onFocus={e=>e.currentTarget.select()} onChange={e=>setPad(i,e.target.value)}/>
    </label>;
  return <AppDialog className={row||inspecting?"layer-options ac-dialog ac-sized":"layer-options ac-dialog"} title={t("title")} onClose={close}
    headerAction={<button type="button" title={t("refresh")} aria-label={t("refresh")} disabled={busy}
      onClick={()=>{cache.current=undefined;inspect(options,true);}}><ArrowClockwise size={16}/></button>}
    secondaryAction={{label:t(busy?"stop":"cancel"),onClick:busy?stop:close,disabled:writing}}
    primaryAction={{label:t("apply")+(rows.length>1?" × "+(results.length?count:rows.filter(r=>!r.blocked).length):""),
      onClick:()=>execute(true),disabled:!canCrop}}>
    {!row && inspecting && <div className="ac-stage" aria-busy="true">…</div>}
    {row && <fieldset disabled={busy||inspecting}>
      <div className="ac-caption">
        <b title={row.name}>{row.name}</b>
        <span>{row.width} × {row.height}</span>
        {box && <strong>→ {box.width} × {box.height}</strong>}
      </div>
      <div className={scope==="selected"?"ac-warning":"ac-note"}>
        {t(target)}{row.copy?" · "+t("isolate"):row.refs && !row.instances?" · "+t("affects"):""}
      </div>
      {rows.length>1 && <div className="ac-list">{rows.map((r,i)=>
        <button key={r.id} aria-pressed={i===index} onClick={()=>select(i)}>
          {r.name}{r.blocked?" · "+t(r.blocked):boxes[i]?" · "+boxes[i]!.width+"×"+boxes[i]!.height:""}
        </button>)}</div>}
      <div className="ac-stage">
        {extent && box && result?.thumb?<svg viewBox={[extent.x,extent.y,extent.w,extent.h].join(" ")} aria-label={t("preview")}>
          <image width={row.width} height={row.height} href={result.thumb}/>
          <rect width={row.width} height={row.height} vectorEffect="non-scaling-stroke" fill="none" stroke="var(--nw-text-dim)"/>
          <rect {...box} fill="var(--nw-accent-soft)" stroke="var(--nw-accent)" strokeWidth={1.5} strokeDasharray="6 3" vectorEffect="non-scaling-stroke"/>
        </svg>:<button disabled={!available||busy} onClick={()=>execute(false)}>
          <Eye size={17}/>{t(renderFailed?"retry":"preview")}
        </button>}
      </div>
      <div className="ac-padding">
        {split?<span>{t("pad")} · px</span>:padField("top",0)}
        <button type="button" aria-expanded={split} onClick={()=>{toggle(!split);change(pads.map(()=>pads[0]));}}>
          {split?<LinkSimple size={15}/>:<LinkBreak size={15}/>}{t(split?"link":"split")}
        </button>
      </div>
      {split && <div className="ac-sides">{sides.map(padField)}</div>}
      {animated && <label className="ac-motion">
        <input type="checkbox" checked={full} onChange={e=>set({...options,range:e.target.checked?"full":"frame"})}/>
        {t("full")}<span>{full?t("scan")+" · "+rows.reduce((sum,r)=>sum+(r.blocked?0:r.frames),0)+" f":t("frame")}</span>
      </label>}
    </fieldset>}
    {busy && progress[1]>1 && <progress max={progress[1]} value={progress[0]}/>}
    {message && <div role="status" className={busy?"ac-note":"ac-warning"}>{message}</div>}
  </AppDialog>;
}
