import { useRef, type PointerEvent } from "react";
import { timingPresets, type TimingCurve } from "../layers/staggerTiming";
import { useLanguage } from "../i18n/LanguageProvider";
import { staggerText } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";

type Props={curve:TimingCurve;change:(curve:TimingCurve)=>void;delays:number[];span:number};
type Handle=0 | 2;
const presets=Object.keys(timingPresets) as (keyof typeof timingPresets)[];
const clamp=(n:number)=>Math.max(0,Math.min(1,n));

export function StaggerCurve({curve,change,delays,span}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const label=staggerText.handle[locale];
  const plot=useRef<HTMLDivElement>(null);
  const drag=useRef<{index:Handle;id:number}>();
  const [x,y,z,w]=curve;
  function adjust(index:Handle,delay:number,rank:number){
    // Keep the time and group axes monotone. The first and last start stay fixed.
    change(index===0?[Math.min(z-.1,clamp(rank)),Math.min(w,clamp(delay)),z,w]:
      [x,y,Math.max(x+.1,clamp(rank)),Math.max(y,clamp(delay))]);
  }
  function move(e:PointerEvent){
    if(!plot.current || drag.current?.id!==e.pointerId) return;
    const box=plot.current.getBoundingClientRect();
    const snap=(n:number)=>Math.abs(n-.5)<.02 ? .5 : n<.025?0:n>.975?1:n;
    adjust(drag.current.index,snap((e.clientX-box.left)/box.width),snap((box.bottom-e.clientY)/box.height));
  }
  function stop(){drag.current=undefined;}
  return <div className="stagger-curve">
    <div className="stagger-plot" title={label}>
      <div ref={plot}>
        {/* Horizontal time axis, vertical group rank. Coordinates in the timing model are reversed. */}
        <svg viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
          <path d={"M0 80 L"+200*y+" "+80*(1-x)+" M200 0 L"+200*w+" "+80*(1-z)}
            stroke="var(--nw-text-muted)" strokeWidth="1.4" fill="none"/>
          <path d={"M0 80 C"+[200*y,80*(1-x),200*w,80*(1-z),200,0].join(" ")}
            stroke="currentColor" strokeWidth="2.3" fill="none"/>
          {delays.map((delay,i)=> <circle key={i} cx={200*delay/span}
            cy={80*(1-i/Math.max(1,delays.length-1))} r="2.8" fill="var(--nw-text)"/>)}
        </svg>
        {([0,2] as const).map(index=><button type="button" key={index} aria-label={label+" "+(index===0?1:2)}
          style={{left:100*curve[index+1]+"%",top:100*(1-curve[index])+"%"}}
          onPointerDown={e=>{
            if(e.button!==0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={index,id:e.pointerId};
          }} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
          onKeyDown={e=>{
            const dx=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft");
            const dy=Number(e.key==="ArrowUp")-Number(e.key==="ArrowDown");
            if(!dx && !dy) return;
            e.preventDefault();
            const step=e.shiftKey ? .1 : .02;
            adjust(index,curve[index+1]+dx*step,curve[index]+dy*step);
          }}/>)}
      </div>
    </div>
    <div className="stagger-presets">
      {presets.map(id=><button key={id} aria-pressed={curve.every((n,i)=>n===timingPresets[id][i])}
        onClick={()=>change(timingPresets[id])}>{staggerText[id][locale]}</button>)}
    </div>
  </div>;
}
