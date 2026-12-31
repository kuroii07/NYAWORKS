import { useState } from "react";
import { ArrowClockwise, ChartLine, Minus, Plus, Shuffle } from "@phosphor-icons/react";
import type { LayerToolReview } from "../actions/layerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText, offsetCopy, staggerText } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import { alignDirections, staggerDirections, staggerPlan, type StaggerDirection, type StaggerMode, type KeyAnchor } from "../layers/stagger";
import { timingDelays, timingPresets, type Timing, type TimingCurve } from "../layers/staggerTiming";
import { StaggerCurve } from "./StaggerCurve";
import { OffsetIcon } from "./LayerOffsetDialog";
import { AppDialog } from "./AppDialog";
import "./staggerDialog.css";

type Props={
  review:Extract<LayerToolReview,{key:"staggerKeys"}>;
  original:Extract<LayerToolReview,{key:"staggerKeys"}>;
  stale:boolean;
  onRead:()=>void;
  pending:boolean;
  onClose:()=>void;
  onApply:(deltas:number[],atPlayhead:boolean)=>void;
};

function OrderIcon({direction}:{direction:StaggerDirection}){
  const offsets={down:[0,5,10,15,20],up:[20,15,10,5,0],center:[20,10,0,10,20],edges:[0,10,20,10,0]};
  return <svg viewBox="0 0 40 26" width="38" height="25" aria-hidden="true">
    {offsets[direction].map((x,i)=><rect key={i} x={x+1} y={2+5*i} width="18" height="2.6" rx="1.3" fill="currentColor"/>)}
  </svg>;
}

function Frames({label,value,change,max=Number.MAX_SAFE_INTEGER}:{
  label:string;value:string;change:(s:string)=>void;max?:number
}){
  const n=Number(value);
  const bump=(d:number)=>change(String(Math.max(1,Math.min(max,(Number.isSafeInteger(n)?n:0)+d))));
  return <div className="stagger-number">
    <span>{label}</span>
    <div>
      <button aria-label={label+" −"} disabled={n===1} onClick={()=>bump(-1)}><Minus size={14}/></button>
      <input aria-label={label} type="text" inputMode="numeric" value={value} onFocus={e=>e.target.select()}
        onChange={e=>change(e.target.value)}
        onKeyDown={e=>{
          if(e.key==="ArrowUp" || e.key==="ArrowDown"){e.preventDefault();bump(e.key==="ArrowUp"?1:-1);}
        }}/>
      <button aria-label={label+" +"} disabled={n>=max} onClick={()=>bump(1)}><Plus size={14}/></button>
    </div>
  </div>;
}

const valid=(s:string)=>/^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s)>0;
export function StaggerDialog({review,original,stale,pending,onClose,onApply,onRead}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(id:keyof typeof staggerText)=>staggerText[id][locale];
  const [direction,setDirection]=useState<StaggerDirection>("down");
  const [mode,setMode]=useState<Timing["kind"] | typeof alignDirections[number]>("even");
  const [curve,setCurve]=useState<TimingCurve>(timingPresets.early);
  const [span,setSpan]=useState("20");
  const [range,setRange]=useState("20");
  const [shuffle,setShuffle]=useState(true);
  const [seed,setSeed]=useState(()=>Math.floor(Math.random()*4294967296));
  const [anchor,setAnchor]=useState<KeyAnchor>("playhead");
  const [step,setStep]=useState("3");
  const [size,setSize]=useState("1");
  const [keep,setKeep]=useState(false);
  const {rows,display,playhead}=review;
  const end=mode==="alignOut";
  const align=mode==="alignIn" || end;
  const random=mode==="random",shuffled=random && shuffle;
  const order:StaggerMode=align?mode:shuffled?"down":direction;
  const value=mode==="curve"?span:random?range:step;
  const ready=align || (valid(value) && valid(size));
  const timing:Timing=mode==="curve"?{kind:"curve",curve}:random?{kind:"random",seed,shuffle}:{kind:"even"};
  const amount=!align && ready?Number(value):3;
  const plan=staggerPlan(rows,order,amount,!align && ready?Number(size):1,keep,
    anchor,playhead,original.rows,timing);
  const {items,blocked,delays}=plan;
  const groupsNeeded=plan.symmetric?3:2;
  const warning=stale?t("refresh"):!ready?t(mode==="even"?"invalid":"invalidSpan"):
    !align && plan.groups<groupsNeeded?t("few").replace("{n}",String(groupsNeeded)):
    blocked?"#"+blocked.row.index+" "+blocked.row.name+" · "+t(blocked.error==="keysRange"?"limit":"conflict"):null;
  const fixed=(mode==="curve" || (random && !shuffle)) && delays.length===amount+1;
  const endpoints=mode==="curve" && delays.length===2;
  const crowded=(random || mode==="curve") && delays.length>amount+1;
  function reroll(){
    let next=seed;
    for(let i=0;i<32;i++){
      next=(Math.imul(next,22695477)+1)>>>0;
      const candidate=timingDelays(delays.length,amount,{kind:"random",seed:next,shuffle});
      if(candidate.some((d,j)=>d!==delays[j])) break;
    }
    setSeed(next);
  }
  const min=Math.min(...items.map(a=>a.start)),max=Math.max(...items.map(a=>a.end));
  const pct=(frame:number)=>100*(frame-min)/Math.max(1,max-min);
  const frame=(n:number)=>String(Number((n+display).toFixed(2)));
  const targets={playhead:offsetCopy.playhead[locale]+" "+frame(playhead),
    extreme:t(end?"latest":"earliest"),layer:t(end?"last":"first")};
  const hint=align?t(end?"alignEnd":"alignStart").replace("{target}",targets[anchor]):t(keep?"keepHint":"alignHint");
  const applied=!warning && !plan.changed && original.token!==review.token;
  const count=rows.reduce((sum,row)=>sum+row.times.length,0);
  const summary=keyframeText.summary[locale].replace("{l}",String(rows.length)).replace("{n}",String(count));
  return <AppDialog className={"layer-options stagger-dialog timing-"+mode} title={t("label")} onClose={onClose}
    headerAction={<span>{summary}</span>}
    tertiaryAction={{label:keyframeText.read[locale],disabled:pending,onClick:onRead}}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:applied?t("applied"):keyframeText.apply[locale],disabled:pending || !!warning || !plan.changed,
      onClick:()=>onApply(items.map(item=>item.delta),align && anchor==="playhead")}}>
    <div className="stagger-modes">
      <div className="stagger-align">
        {alignDirections.map(d=><button key={d} aria-pressed={d===mode} onClick={()=>setMode(d)}>
          <OffsetIcon tool={d}/>{offsetCopy[d][locale]}
        </button>)}
      </div>
      {(["even","curve","random"] as const).map(m=><button key={m} data-timing={m} aria-pressed={mode===m}
        onClick={()=>setMode(m)}>
        {m==="even"?<OrderIcon direction="down"/>:m==="curve"?<ChartLine size={20}/>:<Shuffle size={20}/>}
        {t(m)}
      </button>)}
    </div>
    {align?<div className="stagger-anchors">
      {(["playhead","extreme","layer"] as const).map(a=><button key={a} aria-pressed={anchor===a}
        onClick={()=>setAnchor(a)}>{targets[a]}</button>)}
    </div>:<>
      {!shuffled && <div className="stagger-orders" role="group" aria-label={t("order")}>
        {staggerDirections.map(d=><button key={d} aria-pressed={d===direction} onClick={()=>setDirection(d)}>
          <OrderIcon direction={d}/>{t(d)}
        </button>)}
      </div>}
      <div className="stagger-settings">
        <Frames label={t(mode==="curve"?"duration":random?"range":"step")} value={value}
          change={mode==="curve"?setSpan:random?setRange:setStep}/>
        <Frames label={t("size")} value={size} change={setSize} max={rows.length}/>
      </div>
      {mode==="curve" && <StaggerCurve curve={curve} change={setCurve} delays={ready?delays:[]} span={amount}/>}
      {random && <div className="stagger-shuffle">
        <label><input type="checkbox" checked={shuffle} onChange={e=>setShuffle(e.target.checked)}/>{t("shuffle")}</label>
        <button onClick={reroll} disabled={pending || fixed || !ready || delays.length<2}>
          <ArrowClockwise size={15}/>{t("reroll")}
        </button>
      </div>}
      <label className="stagger-keep"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>{t("keep")}</label>
    </>}
    {(warning || endpoints || fixed || crowded || align || mode==="even") &&
      <div className="layer-options__note" role={warning?"alert":"status"}>
        {warning || (endpoints?t("endpoints"):fixed?t("dense"):crowded?t("shared"):!plan.changed?keyframeText.unchanged[locale]:hint)}
      </div>}
    <div className="stagger-chart">
      <div className="stagger-head"><strong>{align?t("preview"):t("distribution")}</strong>
        {!align && ready && <div className="stagger-ruler" aria-hidden="true">
          {items.map(({row,start})=><i key={row.index} style={{left:pct(start)+"%"}}/>)}
        </div>}
        <span>{t("span")}</span></div>
      <div className="stagger-rows">
        {ready && items.map(({row,start,end,delta,error})=><div key={row.index} className="stagger-track" data-invalid={!!error}>
          <span title={row.name}>{row.name}</span>
          <div aria-hidden="true">
            <i style={{left:pct(start)+"%",width:pct(end)-pct(start)+"%"}}/>
            {row.times.map((at,j)=>j>0 && at===row.times[j-1]?null:<b key={j} style={{left:pct(at+delta)+"%"}}/>)}
          </div>
          <output>{frame(start)}{start===end?"":" – "+frame(end)}</output>
        </div>)}
      </div>
    </div>
    {mode!=="curve" && <div className="layer-options__note">{t("safe")}</div>}
  </AppDialog>;
}
