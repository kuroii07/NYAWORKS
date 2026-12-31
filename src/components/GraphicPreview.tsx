import {useEffect,useState} from "react";
import {lineAttributes,tipPoints} from "./ArrowStyles";
import {ArrowCounterClockwise,Pause,Play} from "@phosphor-icons/react";
import type {MotionKey} from "../actions/definitions/layerTools";
import type {MotionRow} from "../actions/layerTools";

type Props={disabled:boolean;tool:MotionKey;values:number[];row:MotionRow;title:string;replay:string;play:string;pause:string};

export function GraphicPreview({disabled,tool,values,row,title,replay,play,pause}:Props){
  const [a,b,c,d,group]=values;
  const text=row.sample || "NYAWORKS";
  const fps=row.fps || 25;
  const chars=Array.from(text);
  const span=tool==="arrowMotion"?a+b:tool==="typeMotion"?chars.length*a+b:
    tool==="numberMotion"?c:tool==="fadeMotion"?a+b+Math.round(fps*.75):Math.ceil((b||4)*fps/a);
  const [frame,setFrame]=useState(0);
  const [running,setRunning]=useState(!disabled);
  const [restart,setRestart]=useState(0);
  useEffect(()=>{
    if(!running)return;
    const start=performance.now()-1000*frame/fps;
    const timer=window.setInterval(()=>{
      const next=Math.floor((performance.now()-start)*fps/1000);
      setFrame(Math.min(span,next));
      if(next>=span)setRunning(false);
    },32);
    return ()=>window.clearInterval(timer);
  },[running,fps,span,restart]);
  const unit=(n:number)=>Math.min(1,Math.max(0,n));
  let label=text,opacity=1;
  if(tool==="typeMotion"){
    const n=Math.floor((frame-b)/a);
    label=n<0?"":chars.slice(0,n).join("")+(n<chars.length?["","|","_"][c]:"");
  }else if(tool==="numberMotion"){
    const parts=(a+(b-a)*unit(frame/c)).toFixed(d).split(".");
    if(group)parts[0]=parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,",");
    const token=/[-+]?\d(?:[\d,]*\d)?(?:\.\d+)?/;
    label=token.test(text)?text.replace(token,parts.join(".")):parts.join(".");
  }else if(tool==="fadeMotion"){
    opacity=Math.min(a?unit(frame/a):1,b?unit((span-frame)/b):1);
  }else if(tool==="blinkMotion"){
    const cycle=frame*a/fps+1e-6;
    opacity=(!b || cycle<b) && cycle%1>=d/100?c/100:1;
  }
  if(disabled)return <div className="motion-sketch graphic-sketch"><div className="graphic-sample"><strong>—</strong></div></div>;
  const progress=tool==="arrowMotion"?unit((frame-b)/a):0;
  const end=progress*240+30;
  const y=(x:number)=>43-22*Math.sin((x-30)*Math.PI/120);
  const angle=Math.atan(-22*Math.PI/120*Math.cos(progress*2*Math.PI))*180/Math.PI;
  const path=tool!=="arrowMotion"?"":Array.from({length:121},(_,i)=>[30+i*2,y(30+i*2)].join(",")).join(" ");
  return <div className="motion-sketch graphic-sketch">
    <div className="graphic-heading"><span>{title}</span><small>{frame} / {span} F</small>
      <button type="button" aria-label={replay} title={replay} onClick={()=>{setFrame(0);setRunning(true);setRestart(n=>n+1);}}><ArrowCounterClockwise/></button>
      <button type="button" aria-label={running?pause:play} onClick={()=>{if(frame>=span)setFrame(0);setRunning(!running);}}>{running?<Pause/>:<Play/>}</button>
    </div>
    {tool==="arrowMotion"?<svg className="graphic-arrow" viewBox="0 0 300 86" aria-hidden="true">
      <polyline points={path} className="graphic-track"/>
      <clipPath id="arrow-reveal"><rect x="0" width={end} height="86"/></clipPath>
      {progress>0&&<g><polyline points={path} clipPath="url(#arrow-reveal)" style={lineAttributes(values[4],Math.min(16,c))}/>
      <polygon points={tipPoints(values[5])} fillRule="evenodd" transform={"translate("+end+" "+y(end)+") rotate("+angle+") scale("+Math.min(29,d)+")"}/></g>}
    </svg>:<div className="graphic-sample"><strong style={{opacity}}>{label}</strong></div>}
    <input aria-label={title} type="range" min={0} max={span} value={frame} onChange={e=>{setRunning(false);setFrame(Number(e.target.value));}}/>
  </div>;
}
