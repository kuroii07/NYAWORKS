import { memo, useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowClockwise, ArrowCounterClockwise, ArrowsLeftRight, ChartLine, Check, ClipboardText,
  Copy, CornersOut, Magnet, Pause, Play, SplitHorizontal, SquaresFour, Trash
} from "@phosphor-icons/react";
import type { KeyOptions } from "../actions/layerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText, layerToolLabels, type LayerTool } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import { layerToolIcons } from "../icons/actionIcons";
import { bezierAt, cubic } from "../layers/bezier";
import { AppDialog } from "./AppDialog";
import "./keyDialog.css";

export type KeyWindow={key:"copyKeys"|"curveKeys";count:number;layers:number;curve?:number[];rhythm?:number[];delta?:[number,number,number?]|null;notice?:{text:string;warning:boolean}};
type Props={state:KeyWindow;pending:boolean;onClose:()=>void;onRun:(key:LayerTool,options?:KeyOptions)=>void};
type Preset={name:string;curve:number[]};
const presets:Preset[]=[
  {name:"Default",curve:[.3333,0,.6667,1]}, {name:"Sine",curve:[.37,0,.63,1]},
  {name:"Quad",curve:[.45,0,.55,1]}, {name:"Expo",curve:[.87,0,.13,1]},
  {name:"Circ",curve:[.785,.135,.15,.86]}, {name:"Back",curve:[.68,-.55,.265,1.55]}
];
const slowStart:Preset[]=[
  {name:"Default",curve:[.42,0,.82,.69]}, {name:"Sine",curve:[.12,0,.39,0]},
  {name:"Quad",curve:[.11,0,.5,0]}, {name:"Expo",curve:[.7,0,.84,0]},
  {name:"Circ",curve:[.55,0,.99,.45]}, {name:"Back",curve:[.36,0,.66,-.56]}
];
const complement=(v:number)=>Number((1-v).toFixed(12));
const flipped=([x,y,z,w]:number[])=>[complement(z),complement(w),complement(x),complement(y)];
const directions={slowStart,bothEnds:presets,slowEnd:slowStart.map(({name,curve})=>({name,curve:flipped(curve)}))};
// Panel-local clipboard, retained across dialog closes without touching the OS clipboard.
let copiedCurve:number[]|undefined;
const instantKey="nyaworks.animation.instant.v1";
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
  const single=state.layers===1;
  const delta=state.delta;
  const timing=state.rhythm;
  const span=timing?.[timing.length-1] ?? 0;
  const hint=timing?t("rhythmHint").replace("{n}",String(timing.length)):t("rhythmSource");
  const signed=(v:number)=>{const n=Number(v.toFixed(2));return (n>0?"+":"")+n;};
  function pasteButton(key:"pasteInKeys"|"pasteOutKeys"|"pasteRelativeKeys"|"pasteReversedKeys",
    hint:string,enabled=true){
    const Icon=layerToolIcons[key];
    const label=layerToolLabels[key][locale];
    return <button className="key-wide" key={key} disabled={empty || !enabled}
      aria-label={label} title={hint} onClick={()=>onRun(key)}>
      <Icon size={19} aria-hidden="true"/>
      <span>{label}<small>{hint}</small></span>
    </button>;
  }
  return <AppDialog className="layer-options key-dialog key-clipboard" title={title} onClose={onClose}
    headerAction={state.notice && <span className="key-feedback" role={state.notice.warning?"alert":"status"}>{state.notice.text}</span>}
    secondaryAction={close} primaryAction={{label:layerToolLabels.pasteKeys[locale],disabled:empty,onClick:()=>onRun("pasteKeys")}}>
    <div className="key-count" aria-live="polite">
      <span>{t("summary").replace("{n}",String(state.count)).replace("{l}",String(state.layers))}</span>
      {delta && <small>ΔX {signed(delta[0])}　ΔY {signed(delta[1])}{delta[2]!==undefined && "　ΔZ "+signed(delta[2])} px</small>}
    </div>
    <div className="key-row">
      <button disabled={pending} onClick={()=>onRun("copyKeys",{keys:"copy"})}>{t("copy")}</button>
      <button disabled={empty} onClick={()=>onRun("copyKeys",{keys:"clear"})}>{t("clear")}</button>
    </div>
    <button className="key-rhythm" disabled={empty || !timing} aria-label={t("rhythm")}
      title={hint} onClick={()=>onRun("copyKeys",{keys:"rhythm"})}>
      <span className="key-rhythm__line">
        <strong>{t("rhythm")}</strong>
        {timing && span>0 && <>
          <span className="key-rhythm__track" aria-hidden="true">
            {timing.map((frame,i)=><i key={i} style={{left:(frame/span*100)+"%"}}/>)}
          </span>
          <span className="key-rhythm__frames">{Number(span.toFixed(2))} f</span>
        </>}
      </span>
      <small>{hint}</small>
    </button>
    <div className="layer-options__note">{t("target")}</div>
    <div className="key-row">
      {(["ease","values"] as const).map(keys=><button key={keys} disabled={empty}
        onClick={()=>onRun("copyKeys",{keys})}>{t(keys)}</button>)}
    </div>
    <div className="key-section">{t("edge")}{!single && <small>{t("single")}</small>}</div>
    {pasteButton("pasteInKeys",t("inDetail"),single)}
    {pasteButton("pasteOutKeys",t("outDetail"),single)}
    <div className="key-section">{t("playhead")}</div>
    {pasteButton("pasteRelativeKeys",t(delta?"relativeDetail":"positionOnly"),!!delta)}
    {pasteButton("pasteReversedKeys",t("reverseDetail"))}
  </AppDialog>;
}

// Sample average speed over one plot interval. At 100% influence on both
// sides, dx/du vanishes at the midpoint, so a point derivative is unbounded.
export function velocity([x,y,z,w]:number[]){
  const count=160;
  const valueAt=(time:number)=>bezierAt(time,[x,y,z,w]);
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
function sampleValues(y:number,w:number){
  return Array.from({length:65},(_,i)=>cubic(y,w,i/64));
}
// Compute the miniature from the stored handles, never from the active graph.
const CurveThumb=memo(function CurveThumb({curve,speed}:{curve:number[];speed:boolean}){
  const [x,y,z,w]=curve;
  const points=speed ? velocity(curve) : [];
  // Sample extrema, including overshoot, but draw an exact cubic in value mode.
  const values=speed ? points.map(p=>p[1]) : sampleValues(y,w);
  const low=Math.min(0,...values),high=Math.max(1,...values);
  const scale=(v:number)=>round(100*(high-v)/(high-low));
  const d=speed ? points.map(([a,b],i)=>(i?"L":"M")+round(100*a)+" "+scale(b)).join(" ") :
    "M0 "+scale(0)+" C"+[100*x,scale(y),100*z,scale(w),100,scale(1)].join(" ");
  return <svg className="key-thumb" aria-hidden="true" viewBox="-6 -7 112 114">
    <path d={d}/>
  </svg>;
});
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

type DragStart={pointer:number;index:number;x:number;y:number;scale:number;curve:number[];
  lockX:boolean;lockY:number|null};
// Pixel tolerances stay stable with panel zoom and graph fitting. Release outside
// the capture radius so a small hand tremor cannot keep toggling the snap.
function snapHeight(value:number,initial:number,held:number|null,px:number){
  if(held!==null && Math.abs(value-held)*px<=9) return held;
  let closest=null,distance=6;
  for(const target of [0,1,initial]){
    const delta=Math.abs(target-value)*px;
    if(delta<=distance){closest=target;distance=delta;}
  }
  return closest;
}
type GraphProps={mirror:boolean;snap:boolean;curve:number[];speed:boolean;range:Bounds;change:(c:number[],gesture?:object)=>void;fit:()=>void};
function Graph({mirror,snap,curve,speed,range,change,fit}:GraphProps){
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
    start.current={pointer:e.pointerId,index,x:e.clientX,y:e.clientY,scale:100*matrix.a,curve,lockX:true,lockY:heights[index/2]};
    setActiveHandle(index);
  }
  function move(e:PointerEvent<SVGCircleElement>){
    const origin=start.current;
    if(!origin || origin.pointer!==e.pointerId) return;
    const {index:i,curve:initial}=origin;
    const dx=e.clientX-origin.x, dy=origin.y-e.clientY;
    const enabled=snap && !e.altKey;
    const initialY=speed ? rateAt(initial,i) : initial[i+1];
    const px=origin.scale/(high-low);
    const rawY=initialY+dy/px;
    origin.lockX=enabled && Math.abs(dx)<=(origin.lockX?9:6);
    origin.lockY=enabled ? snapHeight(rawY,initialY,origin.lockY,px) : null;
    const holdX=origin.lockX || (e.shiftKey && Math.abs(dx)<Math.abs(dy));
    const holdY=e.shiftKey && Math.abs(dx)>=Math.abs(dy);
    const time=holdX || !dx ? initial[i] : clamp(round(initial[i]+dx/origin.scale),i ? 0 : .001,i ? .999 : 1);
    const height=holdY ? initialY : (origin.lockY ?? clamp(rawY,low,high));
    const next=speed ? withRate(initial,i,time,height) : initial.slice();
    if(!speed){
      next[i]=time;
      if(height!==initialY) next[i+1]=round(height);
    }
    if(mirror || e.ctrlKey || e.metaKey){
      next[2-i]=complement(next[i]);
      next[3-i]=complement(next[i+1]);
    }
    change(next,origin);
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
      {speed ? <>
        <path className="key-average" d={"M0 "+scale(1)+"h100"}/>
        <path className="key-zero" d={"M0 "+scale(0)+"h100"}/>
      </> : <path className="key-reference" d={"M0 "+scale(0)+"L100 "+scale(1)}/>}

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
            <title>{(speed ? label+" · "+t("slope")+" ↑ ↓" : label)+" · "+t("mirrorDrag")}</title>
          </circle>
        </g>;
      })}
    </svg>
    {speed && <small>{high}×</small>}
    {clipped && <button className="key-fit" title={t("fit")} aria-label={t("fit")} onClick={fit}><CornersOut size={15}/></button>}
  </div>;
}

// Play the same normalized value curve in either editor view. Reserve room
// for overshoot without clamping the moving marker to the track endpoints.
function MotionPreview({curve,playing,toggle}:{curve:number[];playing:boolean;toggle:()=>void}){
  const {t}=useText();
  const [,a,,b]=curve;
  const values=sampleValues(a,b);
  const low=Math.min(-.04,...values),high=Math.max(1.04,...values);
  return <button type="button" className="key-preview" onClick={toggle}>
    {playing?<Pause weight="fill" size={13}/>:<Play weight="fill" size={13}/>}
    {t(playing?"stop":"preview")}
    <span aria-hidden="true"><i style={{left:(-low*100/(high-low))+"%",width:(100/(high-low))+"%"}}>
      <b className={playing?"key-playing":undefined} key={curve.join(",")} style={playing?{animationTimingFunction:"cubic-bezier("+curve.join(",")+")"}:undefined}/>
    </i></span>
  </button>;
}

function CurveEditor({state,pending,onClose,onRun}:Props){
  const {locale,t}=useText();
  const [speed,setSpeed]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [direction,setDirection]=useState<keyof typeof directions>("bothEnds");
  const [instant,setInstant]=useState(()=>{
    try{return localStorage.getItem(instantKey)!=="off";}catch{return true;}
  });
  const [snap,setSnap]=useState(true);
  const [compact,setCompact]=useState(false);
  const [mirror,setMirror]=useState(false);
  const [copied,setCopied]=useState(copiedCurve);
  const [curve,setCurve]=useState(presets[0].curve);
  const [sync,setSync]=useState(curve[0]*100);
  // An entire pointer gesture is one local undo step. Do not touch AE history.
  type Snapshot={curve:number[];sync:number};
  const history=useRef<{past:Snapshot[];future:Snapshot[];gesture?:object}>({past:[],future:[]}).current;
  const sliderGesture=useRef<object>();
  function edit(next:number[],gesture?:object,nextSync=sync){
    if(nextSync===sync && next.every((v,i)=>v===curve[i])) return;
    if(!gesture || gesture!==history.gesture){
      history.past.push({curve,sync});
      if(history.past.length>60) history.past.shift();
    }
    history.gesture=gesture;
    history.future=[];
    setCurve(next);
    setSync(nextSync);
  }
  function travel(undo:boolean){
    const next=(undo?history.past:history.future).pop();
    if(!next) return;
    (undo?history.future:history.past).push({curve,sync});
    history.gesture=undefined;
    setCurve(next.curve);
    setSync(next.sync);
    setRange(bounds(next.curve,speed));
  }
  // Fit on explicit changes of context only. Pointer movement must never rescale its own coordinates.
  const [range,setRange]=useState(()=>bounds(curve,false));
  const [saved,setSaved]=useState(load);
  const savedGrid=useRef<HTMLDivElement>(null);
  const previousCount=useRef(saved.length);
  useEffect(()=>{
    if(saved.length>previousCount.current) savedGrid.current?.lastElementChild?.scrollIntoView?.({block:"nearest"});
    previousCount.current=saved.length;
  },[saved]);
  const [name,setName]=useState("");
  const [error,setError]=useState(false);
  function loadCurve(c:number[]){
    if(!valid(c)) return;
    edit(c,undefined,Math.abs(c[0]+c[2]-1)<.00001?c[0]*100:sync);
    setRange(bounds(c,speed));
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
    let next=curve;
    if(i!==1) next=withRate(next,0,round(v/100),rateAt(curve,0));
    if(i!==0) next=withRate(next,2,round(1-v/100),rateAt(curve,2));
    edit(next,sliderGesture.current,i===2?v:sync);
  }
  const slider=(i:number)=>{
    const v=[curve[0]*100,(1-curve[2])*100,sync][i];
    const label=t(i===0?"out":i===1?"enter":"both");
    return <label key={i} className="key-slider">
      <span>{label}</span>
      <input type="range" min={.1} max={100} step={.1}
        onPointerDown={()=>{sliderGesture.current={};}} onPointerUp={()=>{sliderGesture.current=undefined;}}
        onKeyDown={()=>{sliderGesture.current=undefined;}}
        onBlur={()=>{sliderGesture.current=undefined;}}
        aria-label={t("influence")+" "+label} value={round(v)} onChange={e=>adjust(i,Number(e.target.value))}/>
      <output>{Number(v.toFixed(2))}%</output>
    </label>;
  };
  const title=name.trim();
  const presetButton=(p:Preset)=><button className="key-apply" key={p.name} disabled={pending}
    aria-current={p.curve.every((n,i)=>Math.abs(n-curve[i])<1e-6) || undefined}
    title={p.name+" · "+t("presetHelp")} onClick={e=>{
      if(instant && !e.shiftKey) apply(p.curve);
      else {loadCurve(p.curve);setPlaying(true);}
    }}>
    <CurveThumb curve={p.curve} speed={speed}/><span>{p.name}</span>
  </button>;
  return <AppDialog className={"layer-options key-dialog key-editor"+(compact?" key-library-only":"")+(saved.length?" key-has-saved":"")} title={layerToolLabels.curveKeys[locale]} onClose={onClose}
    secondaryAction={{label:t("close"),onClick:onClose,disabled:pending}}
    headerAction={<MotionPreview curve={curve} playing={playing} toggle={()=>setPlaying(!playing)}/>}
    tertiaryAction={{label:t("read"),onClick:()=>onRun("curveKeys",{keys:"read"}),disabled:pending}}
    primaryAction={{label:t("apply"),onClick:()=>apply(curve),disabled:pending}}>
    <div className="key-row key-tabs">
      {[false,true].map(v=><button key={String(v)} aria-pressed={speed===v} onClick={()=>{setSpeed(v);setRange(bounds(curve,v));}}>{t(v?"speed":"value")}</button>)}
      {!compact && <button className="key-snap" aria-label={t("snap")} aria-pressed={snap} title={t("snapHelp")} onClick={()=>setSnap(!snap)}><Magnet size={17} weight={snap?"fill":"regular"}/></button>}
      <button className="key-compact" title={t(compact?"showGraph":"libraryOnly")} aria-label={t(compact?"showGraph":"libraryOnly")} onClick={()=>setCompact(!compact)}>{compact?<ChartLine size={17}/>:<SquaresFour size={17}/>}</button>
    </div>
    {!compact && <>
      <Graph mirror={mirror} snap={snap} curve={curve} speed={speed} range={range} change={(next,gesture)=>{
        edit(next,gesture,Math.abs(next[0]+next[2]-1)<1e-6?next[0]*100:sync);
      }} fit={()=>setRange(bounds(curve,speed))}/>
      <div className="key-tools">
        <button disabled={!history.past.length} title={t("undoCurve")} aria-label={t("undoCurve")} onClick={()=>travel(true)}><ArrowCounterClockwise/></button>
        <button disabled={!history.future.length} title={t("redoCurve")} aria-label={t("redoCurve")} onClick={()=>travel(false)}><ArrowClockwise/></button>
        <button title={t("flipCurve")} aria-label={t("flipCurve")} onClick={()=>loadCurve(flipped(curve))}><ArrowsLeftRight/></button>
        <button aria-pressed={mirror} aria-label={t("mirrorCurve")} title={t("mirrorCurve")+" · "+t("mirrorDrag")} onClick={()=>setMirror(!mirror)}><SplitHorizontal/></button>
        <button title={t("copyCurve")} aria-label={t("copyCurve")} onClick={()=>{copiedCurve=curve;setCopied(curve);}}>
          {copied===curve?<Check/>:<Copy/>}
        </button>
        <button disabled={!copied} title={t("pasteCurve")} aria-label={t("pasteCurve")} onClick={()=>copied && loadCurve(copied)}><ClipboardText/></button>
      </div>
      <div>
        <small className="key-slider-heading">
          {speed ? <b className="key-legend"><i/>0× {t("stopped")}<i/>1× {t("average")}</b> : t("influence")}
          {speed && <span title={t("slope")}>{t("out")} {Number(rateAt(curve,0).toFixed(2))}× · {t("enter")} {Number(rateAt(curve,2).toFixed(2))}×</span>}
        </small>
        {slider(0)}{slider(2)}{slider(1)}
      </div>
      <div className="key-row key-save">
        <input value={name} maxLength={28} placeholder={t("name")} aria-label={t("name")} onChange={e=>setName(e.target.value)}/>
        <button disabled={!title || [...presets,...saved].some(p=>p.name===title)}
          onClick={()=>store([...saved,{name:title,curve}])}>{t("save")}</button>
      </div>
    </>}
    {error && <div role="alert" className="layer-options__note">{t("writeError")}</div>}
    <div className="key-library">
      <div role="group" aria-label={t("direction")}>
        {(["slowStart","bothEnds","slowEnd"] as const).map(d=><button key={d} aria-pressed={direction===d}
          onClick={()=>setDirection(d)}>{t(d)}</button>)}
      </div>
      <label title={t("presetHelp")}><input type="checkbox" checked={instant} onChange={e=>{
        const enabled=e.target.checked;
        setInstant(enabled);
        try{localStorage.setItem(instantKey,enabled?"on":"off");}catch{ /* Session only. */ }
      }}/>{t("instant")}</label>
    </div>
    <div className="key-presets">{directions[direction].map(presetButton)}</div>
    {saved.length>0 && <div className="key-custom" ref={savedGrid}>
      {saved.map(p=><div className="key-saved" key={p.name}>
        {presetButton(p)}
        <button className="key-remove" disabled={pending} aria-label={t("clear")+" "+p.name}
          title={t("clear")+" · "+p.name} onClick={()=>store(saved.filter(item=>item!==p))}><Trash size={14}/></button>
      </div>)}
    </div>}
  </AppDialog>;
}
