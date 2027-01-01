import {useCompositionSelection} from "../components/useCompositionSelection";
import {useRef,useState} from "react";
import {ArrowClockwise,ArrowsOut,ArrowsIn,Eye,EyeSlash,Magnet,Lock,Copy,Clipboard,Trash,X,ImageSquare,
  Crosshair,GridNine,Columns,FrameCorners,GridFour,Cube,Spiral,FilmStrip,BoundingBox} from "@phosphor-icons/react";
import {AppDialog} from "../components/AppDialog";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compLabels,compText} from "../i18n/compositions";
import {cropText} from "../autoCrop/copy";
import {loadPreviewFrame} from "../autoCrop/model";
import {guideText} from "./copy";
import {draft,unique,scaled,defaults,presets,spiral,perspective,matteHeight,type LayerKind,type Review,type Preset,type GuideRequest,type Line,type Settings} from "./model";
import "./guides.css";

const words={...compText,...cropText,...guideText};
const icons=[Crosshair,GridNine,BoundingBox,GridFour,FrameCorners,Columns,Cube,Spiral,FilmStrip];
type Word=keyof typeof words;
let clip:{lines:Line[];width:number;height:number}|undefined;

function Overlay({kind,value,w,h,completion=75}:{kind:LayerKind;value:number;w:number;h:number;completion?:number}){
  if(kind==="perspective"){
    const shape=perspective(w,h,value);
    return shape&&<g data-perspective={value}>
      {shape.frames.map((frame,i)=><rect key={i} {...frame}/>)}
      {shape.rays.map(([x,y],i)=><path key={i} d={"M"+x+" "+y+"L"+w/2+" "+h/2}/>)}
    </g>;
  }
  if(kind==="film"){
    const b=value===0?Math.max(0,(h-w/2.39)/2)*Math.min(1,Math.max(0,completion/100)):matteHeight(h,completion);
    return <g stroke="none" fill="black"><rect width={w} height={b}/><rect y={h-b} width={w} height={b}/></g>;
  }
  if(kind==="spiral")return <polyline points={spiral(w,h,value).map(p=>p.join(",")).join(" ")}/>;
  if(kind!=="plane")return null;
  function point(x:number,y:number){
    const d=1/(1+1.6*y);
    if(value===1)return [w*(.5+(x-.5)*d),h*(.45+.55*d)];
    if(value===2)return [w*(.45+.55*d),h*(.5+(x-.5)*d)];
    return [x*w,y*h];
  }
  return <>{Array.from({length:11},(_,i)=><path key={i} d={"M"+point(i/10,0)+"L"+point(i/10,1)+"M"+point(0,i/10)+"L"+point(1,i/10)}/>)}</>;
}
type Change=Omit<Extract<GuideRequest,{op:"lines"}>,"token"> |
  {op:LayerKind;value:number;label:string;control:string} |
  {op:"toggle"|"remove"|"clearGuides";index:number;layer:boolean} |
  {op:"visible"|"snap"|"lock"|"guideFrame"};
export function GuideDialog({initial,close}:{initial:Review;close:()=>void}){
  const locale=selectionLocale(useLanguage().languageId),service=useActionService();
  const t=(key:Word)=>words[key][locale];
  const [c,setComp]=useState(initial),[s,set]=useState(defaults),[k,pick]=useState<Preset>("center");
  const [busy,wait]=useState(false),[manage,tab]=useState(false),[zoom,enlarge]=useState(false);
  const [sure,ask]=useState(false),[msg,note]=useState(""),[image,show]=useState("");
  const block=useRef(false);
  const w=c.width*c.par,h=c.height,layer=k==="plane"||k==="spiral"||k==="film";
  const lines=draft(k,s,c),pending=unique(lines||[],c.lines,c);
  const overlay:{kind:LayerKind;value:number}|null=k==="plane"
    ? s.plane===0?{kind:"perspective",value:s.depth}:{kind:"plane",value:s.plane-1}
    : k==="film"||k==="spiral"?{kind:k,value:s[k]}:null;
  const hasMatte=k==="film" && c.layers.some(l=>l.type==="film" && l.enabled);
  const duplicate=overlay && overlay.kind!=="film" && c.layers.some(l=>l.type===overlay.kind && l.value===overlay.value);
  const managed=c.lines.filter(l=>l.owned).length+c.layers.length;
  const canClear=c.lines.some(l=>l.owned)||c.layers.some(l=>!l.locked);
  const exit=()=>{if(!block.current){if(zoom)enlarge(false);else if(sure)ask(false);else close();}};
  const run=(r?:GuideRequest)=>service.run(compId("compGuides"),r?{composition:r}:undefined);
  const [empty,setEmpty]=useState("");
  useCompositionSelection("compGuides",empty||c.selection,busy,next=>void change(undefined,undefined,next));
  async function change(a?:Change,targetId?:number,selection?:string){
    if(block.current)return;
    block.current=true;wait(true);ask(false);note("");
    try{
      const result=await run(a?{...a,token:c.token,targetId:c.targetId}:targetId?{op:"guideTarget",targetId}:undefined);
      if(!result.success){
        const reason=result.error?.code;
        if(reason==="noComp" && (selection || c.selection)){
          setEmpty(selection||c.selection!);show("");return;
        }
        if(reason==="stale"){
          const fresh=await run();
          if(fresh.success){setComp(fresh.data as Review);show("");}
        }
        note(t(reason==="stale"||reason==="noComp"||reason==="render"||reason==="invalid"?reason:"failed"));return;
      }
      if(a?.op==="guideFrame"){
        const img=await loadPreviewFrame((result.data as {path:string}).path);
        const canvas=document.createElement("canvas"),ratio=Math.min(1,1280/Math.max(img.width,img.height));
        canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio));
        canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);show(canvas.toDataURL());return;
      }
      const next=result.data as Review;
      setEmpty("");setComp(next);
      if(!a||a.op==="film"||a.op==="toggle"||a.op==="clearGuides"||a.op==="remove")show("");
      if(a && next.count && a.op!=="toggle")note(t(a.op==="remove"||a.op==="clearGuides"?"removed":"added")+" × "+next.count);
      else if(a && ["lines","plane","perspective","film","spiral"].includes(a.op))note(t("same"));
    }catch{note(t(a?.op==="guideFrame"?"render":"failed"));}
    finally{
      if(a?.op==="guideFrame")try{await run({op:"guideClean"});}catch{note(t("render"));}
      block.current=false;wait(false);
    }
  }
  function copy(paste:boolean){
    if(!paste){
      clip=c.lines.length?{width:c.width,height:c.height,lines:c.lines}:undefined;
      note(t("copied")+" × "+c.lines.length);return;
    }
    if(!clip){note(t("empty"));return;}
    const batch=unique(scaled(clip.lines,clip,c),c.lines,c);
    if(batch.length)void change({op:"lines",lines:batch});else note(t("same"));
  }
  function update(part:Partial<Settings>){set({...s,...part});note("");}
  function field(key:Exclude<keyof Settings,"split"|"px"|"plane"|"axis"|"spiral"|"film">,min:number,max:number){
    const n=s[key];
    return <label>{t(key)}<input type="number" min={min} max={max} step={1} aria-label={t(key)} value={Number.isFinite(n)?n:""}
      aria-invalid={!(n>=min&&n<=max)||(["cols","rows","depth","parts"].includes(key)&&!Number.isInteger(n))} onFocus={e=>e.currentTarget.select()} onChange={e=>update({[key]:e.target.valueAsNumber})}/></label>;
  }
  function options(key:"plane"|"spiral",names:Word[]){
    return <div className="gd-options">{names.map((id,i)=><button key={id} aria-pressed={s[key]===i} onClick={()=>update({[key]:i})}>{t(id)}</button>)}</div>;
  }
  const controls=k==="divide"?<>
    <div className="gd-options">{(["cols","rows"] as const).map((v,i)=><button key={v} aria-pressed={s.axis===1-i} onClick={()=>update({axis:1-i})}>{t(v)}</button>)}{field("parts",2,99)}</div>
    <div className="gd-options">{[2,3,4,5].map(n=><button key={n} aria-pressed={s.parts===n} onClick={()=>update({parts:n})}>{n}</button>)}</div>
  </>:k==="grid"?<div className="gd-options">{field("cols",2,32)}{field("rows",2,32)}</div>:
  k==="margin"?<>
    <div className="gd-options">{["%","px"].map((u,i)=><button key={u} aria-pressed={s.px===!!i} onClick={()=>{
      if(s.px===!!i)return;
      const v=i?Math.min(60,Math.floor(Math.min(c.width,h)/4)):8;update({px:!!i,pad:v,left:v,right:v,top:v,bottom:v});
    }}>{u}</button>)}<button aria-pressed={s.split} onClick={()=>update({split:!s.split})}>{t(s.split?"link":"split")}</button></div>
    <div className="gd-fields">{(s.split?["left","top","right","bottom"] as const:["pad"] as const).map(v=><div key={v}>{field(v,0,s.px?Math.ceil((v==="pad"?Math.min(c.width,h):v==="left"||v==="right"?c.width:h)/2)-1:49)}</div>)}</div>
  </>:k==="plane"?<>
    {options(k,["single","view","floor","side"])}
    {s.plane===0&&<div className="gd-between">{field("depth",2,12)}<small>2 – 12</small></div>}
  </>:k==="spiral"?options(k,["tl","tr","br","bl"]):
    k==="film"?<span>{t("movie")}</span>:<span>{k==="center"?"50%":k==="thirds"?"⅓   ·   ⅔":"38.2%   ·   61.8%"}　{t("native")}</span>;
  const draw=(values:Line[])=>values.map(({axis,pos},i)=>axis?<path key={i} d={"M"+pos*c.par+" 0V"+h}/>:<path key={i} d={"M0 "+pos+"H"+w}/>);
  const config=<div className="gd-card"><div className="gd-between"><b>{t(k)}</b><small>{layer&&k!=="film"?t("guide"):k==="grid"?"2 – 32":k==="divide"?"2 – 99":""}</small></div>{controls}</div>;
  const label=manage?t(sure?"sure":"create"):!lines?t("invalid"):layer?duplicate?t("same"):t(k==="film"?"matte":"newLayer"):pending.length?t("add")+" × "+pending.length:t("same");
  function submit(){
    if(manage){
      if(sure)void change({op:"clearGuides",index:0,layer:false});else tab(false);
    }else if(overlay && lines){
      const suffix=overlay.kind==="perspective"?t("single")+" "+s.depth:overlay.kind==="plane"?["XY","XZ","YZ"][overlay.value]:"";
      void change({op:overlay.kind,value:overlay.value,label:t(k)+(suffix?" · "+suffix:""),control:t("control")});
    }
    else if(pending.length)void change({op:"lines",lines:pending});
  }
  if(empty)return <AppDialog className="layer-options gd-dialog" title={compLabels.compGuides[locale]} onClose={close}
    headerAction={<button disabled={busy} onClick={()=>void change()} aria-label={t("refresh")}><ArrowClockwise/></button>}
    primaryAction={{label:t("close"),onClick:close,disabled:busy}}>
    <div className="gd-status" role="status">{t("projectSelection")}</div>
  </AppDialog>;
  return <AppDialog className={"layer-options gd-dialog"+(zoom?" gd-zoom":"")} title={compLabels.compGuides[locale]} onClose={exit} closeOnBackdrop={false}
    headerAction={<><button title={t("refresh")} aria-label={t("refresh")} disabled={busy} onClick={()=>void change()}><ArrowClockwise/></button><button aria-label={t("close")} onClick={exit}><X/></button></>}
    secondaryAction={{label:t(sure?"cancel":"close"),onClick:exit,disabled:busy}}
    primaryAction={{label,disabled:busy||(!manage&&(!lines||duplicate||(!layer&&!pending.length))),onClick:submit}}
    actionHint={<div className="gd-status" role="status">{sure?t("safe"):msg||(!lines&&k==="margin"?t("range"):t("help"))}</div>}>
    <fieldset disabled={busy}>
      <div className="gd-between"><b title={c.name}>{c.name}</b><small>{c.width} × {c.height}</small></div>
      {c.targets && c.targets.length>1 && <div className="gd-targets">
        <small>{t("currentOnly")}</small>
        {c.targets.map((item,i)=><button key={item.id} title={item.name} aria-pressed={item.id===c.targetId}
          onClick={()=>{if(item.id!==c.targetId)void change(undefined,item.id);}}><span>{i+1} · {item.name}</span></button>)}
      </div>}
      <div className="gd-stage">
        <svg viewBox={"0 0 "+w+" "+h} role="img" aria-label={t("preview")}>
          <rect width={w} height={h} fill="var(--nw-preview-placeholder)"/>
          {image?<image href={image} width={w} height={h} preserveAspectRatio="none"/>:
            <g fill="var(--nw-text-dim)" opacity=".3">{Array.from({length:45},(_,i)=><circle key={i} cx={w*(i%9+1)/10} cy={h*(Math.floor(i/9)+1)/6} r={Math.min(w,h)/220}/>)}</g>}
          <g fill="none" strokeWidth={Math.max(w,h)/(zoom?520:310)}>
            <g stroke="var(--gd-existing)">{c.visible!==false&&draw(c.lines)}{c.layers.filter(l=>l.enabled && (!image||l.type!=="film")).map(l=><Overlay key={l.id} kind={l.type} value={l.value} completion={l.completion??(l.value===0?100:75)} w={w} h={h}/>)}</g>
            {!manage&&!duplicate&&!hasMatte&&<g stroke="var(--gd-draft)" strokeDasharray={layer||k==="grid"?undefined:Math.max(w,h)/55}>{draw(pending)}{overlay&&lines&&<Overlay {...overlay} w={w} h={h}/>}</g>}
          </g>
        </svg>
        <button disabled={sure} aria-label={t("zoom")} onClick={()=>enlarge(!zoom)}>{zoom?<ArrowsIn/>:<ArrowsOut/>}</button>
      </div>
      <div className="gd-between gd-key"><small title={t("diagram")}><i/>{t("draft")}　<i/>{t("existing")} {c.lines.length}</small>
        <button disabled={sure} title={t("read")} onClick={()=>void change({op:"guideFrame"})}><ImageSquare/>{t(image?"frame":"read")}</button></div>
      {!zoom&&<>
        <div className="gd-tools">{(["visible","snap","lock"] as const).map((op,i)=>{
          const Icon=[Eye,Magnet,Lock][i];
          return <button key={op} disabled={sure} aria-pressed={c[op]??undefined} title={t(op)} onClick={()=>void change({op})}><Icon/>{t(op)}</button>;
        })}
        <button disabled={sure} title={t("help")} onClick={e=>copy(e.altKey)}><Copy/>{t("copy")}</button>
        <button disabled={!clip||sure} onClick={()=>copy(true)}><Clipboard/>{t("paste")}</button></div>
        <div className="gd-options gd-tabs">{[false,true].map(v=><button key={String(v)} aria-pressed={manage===v} onClick={()=>{tab(v);ask(false);note("");}}>{t(v?"manage":"create")}{v?" ("+managed+")":""}</button>)}</div>
      </>}
      {manage?<div className="gd-list">
        {!managed&&<span>{t("empty")}</span>}
        {canClear&&!sure&&<button onClick={()=>ask(true)}>{t("clear")}</button>}
        <small>{t("safe")}</small>
        {c.lines.map((l,index)=>l.owned&&<div className="gd-between" key={index}><span>{l.axis?"X":"Y"} · {l.pos} px</span><button aria-label={t("remove")+" "+l.pos} disabled={sure} onClick={()=>void change({op:"remove",index,layer:false})}><Trash/></button></div>)}
        {c.layers.map(l=><div className="gd-between" key={l.id}><b>{l.name}</b>{l.locked?<Lock/>:<>
          <button aria-label={t("toggle")} disabled={sure} onClick={()=>void change({op:"toggle",index:l.id,layer:true})}>{l.enabled?<Eye/>:<EyeSlash/>}</button>
          <button aria-label={t("remove")+" "+l.name} disabled={sure} onClick={()=>void change({op:"remove",index:l.id,layer:true})}><Trash/></button></>}</div>)}
      </div>:<>
        {!zoom&&<div className="gd-presets">{presets.map((v,i)=>{const Icon=icons[i];return <button key={v} data-guide={v} aria-pressed={k===v} onClick={()=>{pick(v);note("");}}><Icon/>{t(v)}</button>;})}</div>}
        {config}
      </>}
    </fieldset>
  </AppDialog>;
}
