import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CornersOut, Trash } from "@phosphor-icons/react";
import type { KeyOptions } from "../actions/layerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText, layerToolLabels, type LayerTool } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import { AppDialog } from "./AppDialog";
import "./keyDialog.css";

export type KeyWindow={key:"copyKeys"|"curveKeys";count:number;layers:number;curve?:number[]};
type Props={state:KeyWindow;pending:boolean;onClose:()=>void;onRun:(key:LayerTool,options?:KeyOptions)=>void};
type Preset={name:string;curve:number[]};
const presets:Preset[]=[
  {name:"Default",curve:[.3333,0,.6667,1]}, {name:"Sine",curve:[.37,0,.63,1]},
  {name:"Quad",curve:[.45,0,.55,1]}, {name:"Expo",curve:[.87,0,.13,1]},
  {name:"Circ",curve:[.785,.135,.15,.86]}, {name:"Back",curve:[.68,-.55,.265,1.55]}
];
const storage="nyaworks.animation.curves.v1";
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const round=(v:number)=>Number(v.toFixed(5));
function valid(c:number[]){
  return Array.isArray(c) && c.length===4 && c.every(Number.isFinite) && c[0]>=.001 && c[0]<=1 &&
    c[2]>=0 && c[2]<=.999 && c[1]>=-2 && c[1]<=3 && c[3]>=-2 && c[3]<=3;
}
function load():Preset[]{
  try {
    const rows=JSON.parse(localStorage.getItem(storage) || "[]");
    if(Array.isArray(rows)) return rows.filter(p=>p && typeof p.name==="string" && valid(p.curve));
  } catch { /* ignore malformed local presets */ }
  return [];
}
function useText(){
  const locale=selectionLocale(useLanguage().languageId);
  return {locale,t:(key:keyof typeof keyframeText)=>keyframeText[key][locale]} as const;
}

export function KeyDialog(props:Props){
  const {state,pending,onClose,onRun}=props;
  const {locale,t}=useText();
  const title=layerToolLabels[state.key][locale];
  const close={label:t("close"),onClick:onClose,disabled:pending};
  if(state.key==="curveKeys") return <CurveEditor {...props}/>;
  const empty=!state.count || pending;
  return <AppDialog className="layer-options key-dialog" title={title} onClose={onClose}
    secondaryAction={close} primaryAction={{label:layerToolLabels.pasteKeys[locale],disabled:empty,onClick:()=>onRun("pasteKeys")}}>
    <div className="key-count" aria-live="polite">
      {t("summary").replace("{n}",String(state.count)).replace("{l}",String(state.layers))}
    </div>
    <div className="key-row">
      <button disabled={pending} onClick={()=>onRun("copyKeys",{keys:"copy"})}>{t("copy")}</button>
      <button disabled={empty} onClick={()=>onRun("copyKeys",{keys:"clear"})}>{t("clear")}</button>
    </div>
    <div className="layer-options__note">{t("target")}</div>
    <div className="key-row">
      {(["ease","values"] as const).map(keys=><button key={keys} disabled={empty}
        onClick={()=>onRun("copyKeys",{keys})}>{t(keys)}</button>)}
    </div>
    <div className="layer-options__note">{t("atIn")}</div>
    <button className="key-wide" disabled={empty || state.layers!==1} onClick={()=>onRun("pasteInKeys")}>{layerToolLabels.pasteInKeys[locale]}</button>
    <div className="layer-options__note">{t("hint")}</div>
    <button className="key-wide" disabled={empty} onClick={()=>onRun("pasteReversedKeys")}>{layerToolLabels.pasteReversedKeys[locale]}</button>
  </AppDialog>;
}

// Sample average speed over one plot interval. At 100% influence on both
// sides, dx/du vanishes at the midpoint, so a point derivative is unbounded.
export function velocity([x,y,z,w]:number[]){
  const count=160;
  const cubic=(a:number,b:number,u:number)=>{
    const v=1-u;
    return 3*v*v*u*a+3*v*u*u*b+u*u*u;
  };
  function valueAt(time:number){
    let lo=0,hi=1;
    for(let n=0;n<32;n++){
      const u=(lo+hi)/2;
      if(cubic(x,z,u)<time) lo=u;
      else hi=u;
    }
    return cubic(y,w,(lo+hi)/2);
  }
  const points=[[0,y/x]];
  let prev=valueAt(.5/count);
  for(let i=1;i<count;i++){
    const next=valueAt((i+.5)/count);
    points.push([i/count,(next-prev)*count]);
    prev=next;
  }
  points.push([1,(1-w)/(1-z)]);
  return points;
}
function path([x,y,z,w]:number[]){
  return "M0 100 C"+[100*x,100-100*y,100*z,100-100*w,100,0].join(" ");
}
type Bounds={low:number;high:number};
function bounds(curve:number[],speed:boolean):Bounds{
  if(!speed) return {low:Math.min(0,curve[1],curve[3]),high:Math.max(1,curve[1],curve[3])};
  const rates=velocity(curve).map(p=>p[1]);
  return {low:Math.min(-2,Math.floor(Math.min(...rates))),high:Math.max(4,Math.ceil(Math.max(...rates)))};
}

function rateAt(curve:number[],i:number){
  return i===0 ? curve[1]/curve[0] : (1-curve[3])/(1-curve[2]);
}

// Update only the requested endpoint. Speed is relative to the segment's average.
function withRate(curve:number[],i:number,x:number,rate:number){
  const next=curve.slice();
  next[i]=x;
  next[i+1]=clamp(Number((i===0 ? x*rate : 1-(1-x)*rate).toFixed(12)),-2,3);
  return next;
}

type DragStart={pointer:number;index:number;x:number;y:number;scale:number;curve:number[]};
type GraphProps={curve:number[];speed:boolean;range:Bounds;change:(c:number[])=>void;fit:()=>void};
function Graph({curve,speed,range,change,fit}:GraphProps){
  const {t}=useText();
  const start=useRef<DragStart|null>(null);
  const [activeHandle,setActiveHandle]=useState<number|null>(null);
  const [x,y,z,w]=curve;
  const {low,high}=range;
  const scale=(n:number)=>100-100*(n-low)/(high-low);
  const points=speed ? velocity(curve) : [];
  const heights=speed ? [rateAt(curve,0),rateAt(curve,2)] : [y,w];
  const outside=(n:number)=>n<low-1e-7 || n>high+1e-7;
  const clipped=heights.some(outside) || points.some(p=>outside(p[1]));
  function begin(e:PointerEvent<SVGCircleElement>){
    if(e.button!==0 || start.current) return;
    const node=e.currentTarget;
    const matrix=node.ownerSVGElement!.getScreenCTM();
    if(!matrix || !matrix.a || !matrix.d) return;
    // Overlapping hit areas send pointerdown to the last painted circle.
    // Choose once in plot coordinates, then keep that endpoint through crossings.
    const px=(e.clientX-matrix.e)/matrix.a;
    const py=(e.clientY-matrix.f)/matrix.d;
    const outY=scale(clamp(heights[0],low,high));
    const inY=scale(clamp(heights[1],low,high));
    const nearerOut=Math.hypot(px-100*x,py-outY)<Math.hypot(px-100*z,py-inY);
    const coincident=Math.abs(x-z)<1e-5 && Math.abs(outY-inY)<1e-3;
    const index=(coincident ? px<100*x : nearerOut) ? 0 : 2;
    if(speed) node.ownerSVGElement!.querySelectorAll("circle")[index/2].focus({preventScroll:true});
    node.setPointerCapture(e.pointerId);
    start.current={pointer:e.pointerId,index,x:e.clientX,y:e.clientY,scale:100*matrix.a,curve};
    setActiveHandle(index);
  }
  function move(e:PointerEvent<SVGCircleElement>){
    const origin=start.current;
    if(!origin || origin.pointer!==e.pointerId) return;
    const {index:i,curve:initial}=origin;
    const dx=(e.clientX-origin.x)/origin.scale;
    const dy=(origin.y-e.clientY)/origin.scale*(high-low);
    const time=dx===0 ? initial[i] : clamp(round(initial[i]+dx),i ? 0 : .001,i ? .999 : 1);
    if(speed) {
      change(withRate(initial,i,time,clamp(rateAt(initial,i)+dy,low,high)));
    } else {
      const next=initial.slice();
      next[i]=time;
      if(dy!==0) next[i+1]=clamp(round(initial[i+1]+dy),low,high);
      change(next);
    }
  }
  function end(e:PointerEvent<SVGCircleElement>){
    if(start.current?.pointer!==e.pointerId) return;
    start.current=null;
    setActiveHandle(null);
  }
  const line=speed ? points.map(([a,b],i)=>(i?"L":"M")+100*a+" "+scale(b)).join(" ") :
    "M0 "+scale(0)+" C"+[100*x,scale(y),100*z,scale(w),100,scale(1)].join(" ");
  return <div className="key-plot">
    <svg className="key-chart" viewBox="-8 -8 116 116">
      <path className="key-grid" d={Array.from({length:11},(_,i)=>"M0 "+i*10+"h100 M"+i*10+" 0v100").join(" ")}/>
      <path className="key-reference" d={speed?"M0 "+scale(1)+"h100 M0 "+scale(0)+"h100":"M0 "+scale(0)+"L100 "+scale(1)}/>
      <svg width="100" height="100" overflow="hidden"><path className="key-line" d={line}/></svg>
      {[0,2].map(i=>{
        const height=heights[i/2];
        const cy=scale(clamp(height,low,high));
        const label=t(i?"enter":"out");
        return <g key={i}>
          <line x1={i?100:0} y1={speed?cy:scale(i?1:0)} x2={100*curve[i]} y2={cy}/>
          <circle cx={100*curve[i]} cy={cy} r="3.5" data-dragging={activeHandle===i || undefined}
            tabIndex={speed ? 0 : undefined} aria-label={speed ? t("slope")+" "+label : undefined}
            role={speed ? "spinbutton" : undefined} aria-valuenow={speed ? round(height) : undefined}
            onKeyDown={e=>{
              if(!speed || (e.key!=="ArrowUp" && e.key!=="ArrowDown")) return;
              e.preventDefault();
              const rate=clamp(height+(e.key==="ArrowUp" ? .01 : -.01),low,high);
              change(withRate(curve,i,curve[i],rate));
            }}
            onPointerDown={begin} onPointerMove={move}
            onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
            <title>{speed ? label+" · "+t("slope")+" ↑ ↓" : label}</title>
          </circle>
        </g>;
      })}
    </svg>
    {speed && <small>{high}×</small>}
    {clipped && <button className="key-fit" title={t("fit")} aria-label={t("fit")} onClick={fit}><CornersOut size={15}/></button>}
  </div>;
}

function CurveEditor({state,pending,onClose,onRun}:Props){
  const {locale,t}=useText();
  const [speed,setSpeed]=useState(false);
  const [curve,setCurve]=useState(presets[0].curve);
  const [sync,setSync]=useState(curve[0]*100);
  // Fit on explicit changes of context only. Pointer movement must never rescale its own coordinates.
  const [range,setRange]=useState(()=>bounds(curve,false));
  const [saved,setSaved]=useState(load);
  const [name,setName]=useState("");
  const [error,setError]=useState(false);
  function loadCurve(c:number[]){
    if(!valid(c)) return;
    setCurve(c);
    setRange(bounds(c,speed));
    if(Math.abs(c[0]+c[2]-1)<.00001) setSync(c[0]*100);
  }
  useEffect(()=>{if(state.curve) loadCurve(state.curve);},[state.curve]);
  function store(list:Preset[]){
    try{localStorage.setItem(storage,JSON.stringify(list));setSaved(list);setName("");setError(false);}
    catch{setError(true);}
  }
  function apply(c:number[]){
    if(pending || !valid(c)) return;
    if(c!==curve) loadCurve(c);
    onRun("curveKeys",{keys:"apply",curve:c});
  }
  function adjust(i:number,v:number){
    if(i===2) setSync(v);
    let next=curve;
    if(i!==1) next=withRate(next,0,round(v/100),rateAt(curve,0));
    if(i!==0) next=withRate(next,2,round(1-v/100),rateAt(curve,2));
    setCurve(next);
  }
  const slider=(i:number)=>{
    const v=[curve[0]*100,(1-curve[2])*100,sync][i];
    const label=t(i===0?"out":i===1?"enter":"both");
    return <label key={i} className="key-slider">
      <span>{label}</span>
      <input type="range" min={.1} max={100} step={.1}
        aria-label={t("influence")+" "+label} value={round(v)} onChange={e=>adjust(i,Number(e.target.value))}/>
      <output>{Number(v.toFixed(2))}%</output>
    </label>;
  };
  const title=name.trim();
  return <AppDialog className="layer-options key-dialog key-editor" title={layerToolLabels.curveKeys[locale]} onClose={onClose}
    secondaryAction={{label:t("close"),onClick:onClose,disabled:pending}}
    tertiaryAction={{label:t("read"),onClick:()=>onRun("curveKeys",{keys:"read"}),disabled:pending}}
    primaryAction={{label:t("apply"),onClick:()=>apply(curve),disabled:pending}}>
    <div className="key-row">
      {[false,true].map(v=><button key={String(v)} aria-pressed={speed===v} onClick={()=>{setSpeed(v);setRange(bounds(curve,v));}}>{t(v?"speed":"value")}</button>)}
    </div>
    <Graph curve={curve} speed={speed} range={range} change={setCurve} fit={()=>setRange(bounds(curve,speed))}/>
    <div>
      <small className="key-slider-heading">
        {t("influence")}
        {speed && <span title={t("slope")}>{t("out")} {Number(rateAt(curve,0).toFixed(2))}× · {t("enter")} {Number(rateAt(curve,2).toFixed(2))}×</span>}
      </small>
      {slider(0)}{slider(2)}{slider(1)}
    </div>
    <div className="key-row key-save">
      <input value={name} maxLength={28} placeholder={t("name")} aria-label={t("name")} onChange={e=>setName(e.target.value)}/>
      <button disabled={!title || [...presets,...saved].some(p=>p.name===title)}
        onClick={()=>store([...saved,{name:title,curve}])}>{t("save")}</button>
    </div>
    {error && <div role="alert" className="layer-options__note">{t("writeError")}</div>}
    <div className="layer-options__note">{t("preset")}</div>
    <div className="key-presets">
      {presets.map(p=><button key={p.name} disabled={pending} onClick={()=>apply(p.curve)}>
        <svg viewBox="-6 -16 112 132"><path d={path(p.curve)}/></svg>{p.name}</button>)}
    </div>
    {saved.map(p=><div key={p.name} className="key-row key-save">
      <button disabled={pending} onClick={()=>apply(p.curve)}>{p.name}</button>
      <button aria-label={t("clear")+" "+p.name} onClick={()=>store(saved.filter(item=>item!==p))}><Trash/></button>
    </div>)}
  </AppDialog>;
}
