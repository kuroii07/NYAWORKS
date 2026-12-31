import {useState} from "react";
import {SlidersHorizontal} from "@phosphor-icons/react";
import {ArrowStyles} from "./ArrowStyles";
import {GraphicPreview} from "./GraphicPreview";
import {toolGroups,type MotionKey} from "../actions/definitions/layerTools";
import {validMotion,type LayerToolReview} from "../actions/layerTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {keyframeText,layerToolLabels,motionText} from "../i18n/layerTools";
import {SettingSelect} from "./SettingSelect";
import {AppDialog} from "./AppDialog";
import "./motionDialog.css";

const defaults:Record<MotionKey,number[]>={
  arrowMotion:[25,0,5,20,0,0],typeMotion:[3,0,1],numberMotion:[0,100,50,0,0],fadeMotion:[12,12],blinkMotion:[2,0,10,50],
  wiggle:[3,20],overshoot:[3,18,5],loopMotion:[0],bounceMotion:[2,35,4],spinMotion:[90,0],
  swingMotion:[1,20,0,0],followMotion:[0,5,100],elasticScale:[2,30,0,2],
  universalLoop:[1,2,0],stepMotion:[3],markerTrigger:[1,0]
};
type Props={
  review:Extract<LayerToolReview,{key:MotionKey}>;
  pending:boolean;onClose:()=>void;onRead:()=>void;onApply:(params:number[])=>void;
};

function sketch(key:MotionKey,p:number[]){
  const [hz,amp,decay]=p;
  if(key==="loopMotion" || key==="universalLoop")
    return (key==="universalLoop"?p[2]:p[0])?"0,69 75,17 150,69 225,17 300,69":"0,69 75,17 75,69 150,17 150,69 225,17 225,69 300,17";
  if(key==="stepMotion"){
    const interval=Math.min(30,hz)*10;
    return Array.from({length:301},(_,x)=>x+","+(70-Math.floor(x/interval)*interval*.18)).join(" ");
  }
  if(key==="markerTrigger"){
    const start=Math.min(190,Math.max(5,45+(hz-1)*45+amp*1.5));
    return "0,68 "+start+",68 "+(start+95)+",18 300,18";
  }
  if(key==="elasticScale"){
    const phase=p[2]*Math.PI/180;
    return Array.from({length:601},(_,i)=>i/2+","+(43-Math.sin(i*hz*Math.PI/150+phase)*40*amp/(20+amp)).toFixed(2)).join(" ");
  }
  if(key==="bounceMotion"){
    return Array.from({length:301},(_,i)=>{
      const t=(i-55)/150;
      if(t<0)return i+","+(12+i);
      let span=1/hz,dt=t,height=.6*amp;
      const loss=Math.exp(-decay/10);
      while(dt>=span && height>.001){dt-=span;span*=loss;height*=loss*loss;}
      return i+","+(67-(height>.001?4*height*(dt/span)*(1-dt/span):0)).toFixed(2);
    }).join(" ");
  }
  if(key==="spinMotion"){
    const slope=(amp?1:-1)*Math.min(35,hz/5);
    return "0,"+(43-slope)+" 300,"+(43+slope);
  }
  if(key==="followMotion"){
    const lag=Math.min(140,amp*5);
    return "0,70 "+(lag+30)+",70 "+(lag+140)+","+(70-decay*.55)+" 300,"+(70-decay*.55);
  }
  const wave=(t:number)=>Math.sin(6.28*t)*.54+Math.cos(9.7*t)*.29+Math.sin(3.8*t)*.17;
  return Array.from({length:301},(_,i)=>{
    const t=(i-75)/150;
    const y=key==="swingMotion"?43-35*amp/(10+amp)*Math.sin(i*hz*Math.PI/75+decay*Math.PI/180):
      key==="wiggle"?43-wave(i*hz/180)*40*amp/(15+amp):
      t<0?32-80*t:32-Math.sin(t*2*Math.PI*hz)*Math.exp(-decay*t)*Math.min(28,amp*.9);
    return i+","+y.toFixed(2);
  }).join(" ");
}

export function MotionDialog({review:{key,rows:targets},pending,onRead,onClose,onApply}:Props){
  const locale=selectionLocale(useLanguage().languageId);
  const t=(name:keyof typeof motionText)=>motionText[name][locale];
  const follow=key==="followMotion";
  const graphic=toolGroups.graphics.some(k=>k===key);
  const media=key==="universalLoop" && targets[0].media;
  const sources=targets.some(r=>r.sourceOnly)?targets.filter(r=>r.sourceOnly):targets.filter(r=>!r.linked);
  const maxKeys=Math.min(...targets.map(r=>r.keys));
  const maxMarkers=Math.min(...targets.map(r=>r.markers||0));
  const initial=targets.find(row=>row.prior)?.prior;
  const [fields,setFields]=useState(()=>{
    const base=media?[0]:defaults[key].slice();
    if(!media && key==="universalLoop")base[1]=maxKeys;
    if(key==="numberMotion"){
      const match=targets[0].sample?.match(/[-+]?\d(?:[\d,]*\d)?(?:\.\d+)?/)?.[0];
      if(match && Math.abs(Number(match.replace(/,/g,"")))<=9999999){
        base[1]=Number(match.replace(/,/g,""))||100;
        base[3]=Math.min(4,match.split(".")[1]?.length||0);
        base[4]=Number(match.includes(","));
      }
    }
    const values=[...(initial || base)];
    if(follow && !sources.some(r=>r.index===values[0]))values[0]=sources[0]?.index || 0;
    if(key==="swingMotion" && !initial && targets.every(r=>r.position))values[3]=2;
    return values.map(String);
  });
  const params=fields.map(v=>/^-?\d*\.?\d+$/.test(v.trim())?Number(v):NaN);
  const rows=follow?targets.filter(r=>r.index!==params[0]):targets;
  const axes=key==="elasticScale"?Math.min(...rows.map(r=>r.axes||2)):Math.min(3,Math.max(...rows.map(r=>r.axes||1)));
  const fixed=rows.some(r=>r.fixed);
  const legacy=rows.some(r=>r.prior&&!r.linked&&!r.fixed);
  const preserve=legacy&&rows.length>1&&rows.every(r=>r.prior&&!r.linked&&!r.fixed);
  const hint=fixed?"fixed":legacy?"upgrade":rows.every(r=>r.linked)?"update":"live";
  const valid=validMotion(key,params) &&
    (!follow || (params[1]*rows.length<=100000&&sources.some(r=>r.index===params[0]))) &&
    (key!=="markerTrigger" || targets.every(r=>params[0]<= (r.markers||0))) &&
    (key!=="elasticScale" || params[3]<=axes) &&
    (media || key!=="universalLoop" || params[1]<=maxKeys);
  function update(i:number,text:string){setFields(prev=>prev.map((s,j)=>j===i?text:s));}
  function field(i:number,name:"frequency"|"amplitude"|"strength"|"decay"|"phase"|"delay"|"speed"|"power"|"startKey"|"endKey"|"steps"|"marker"|"offset"|"elastic"|"durationF"|"delayF"|"perChar"|"weightPx"|"tipPx"|"fromNum"|"toNum"|"digitsNum"|"fadeInF"|"fadeOutF"|"flashes"|"lowLevel"|"duty",
    max:number,slideMax=max,min=(max===30?.1:0),integer=false,slideMin=min){
    const n=params[i],step=integer?1:(max===30?.1:1);
    return <label className={key==="numberMotion"?"motion-field motion-number":"motion-field"}>
      <span>{t(name)}</span>
      <input type="range" aria-label={t(name)} min={slideMin} max={slideMax} step={step}
        value={Number.isFinite(n)?Math.max(slideMin,Math.min(n,slideMax)):slideMin}
        onChange={e=>update(i,String(Math.max(min,Number(e.target.value))))}/>
      <input type="text" inputMode="decimal" title={min+" – "+max} aria-label={t(name)}
        value={fields[i]} aria-invalid={!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n))||(key==="universalLoop"&&params[0]>=params[1])}
        onFocus={e=>e.target.select()} onChange={e=>update(i,e.target.value.replace(",","."))}/>
    </label>;
  }
  function choices(values:readonly string[],selected:number){
    const index=media?0:key==="universalLoop"||key==="typeMotion"?2:key==="elasticScale"||key==="swingMotion"?3:key==="spinMotion"?1:0;
    return <div className="layer-options__choices motion-modes">
      {values.map((label,i)=><button key={i} aria-pressed={selected===i} onClick={()=>update(index,String(i))}>{label}</button>)}
    </div>;
  }
  return <AppDialog className="layer-options motion-dialog" title={layerToolLabels[key][locale]}
    headerAction={<span>{t(media?"mediaCount":"count").replace("{n}",String(rows.length))}</span>} onClose={onClose}
    tertiaryAction={{label:keyframeText.read[locale],disabled:pending,onClick:onRead}}
    secondaryAction={{label:keyframeText.close[locale],disabled:pending,onClick:onClose}}
    primaryAction={{label:keyframeText.apply[locale],disabled:pending||!valid,onClick:()=>onApply(params)}}>
    {follow&&<div className="motion-source"><span>{t("leader")}</span>
      <SettingSelect ariaLabel={t("leader")} value={params[0]} onChange={v=>update(0,String(v))}
        options={sources.map(r=>({value:r.index,label:"#"+r.index+"  "+r.name}))}/>
    </div>}
    <div className="layer-options__rows motion-rows">{rows.map((row,i)=>
      <div key={i}><small>#{row.index}</small><span title={row.name}>{row.name}</span><b>
        {follow?(valid?t("frames").replace("{n}",String(Number((params[1]*(i+1)).toFixed(3)))):"—"):
          media?Number(row.seconds!.toFixed(3))+" s → "+Number(row.until!.toFixed(3))+" s":
          key==="universalLoop"?row.property+" · 1–"+row.keys:key==="markerTrigger"?row.property+" · #1–"+row.markers:row.property}
      </b></div>)}</div>
    {graphic?(<GraphicPreview key={valid?params.join(","):"invalid"} tool={key} values={valid?params:defaults[key]} disabled={!valid} row={rows[0]}
      title={t("preview")} replay={t("replay")} play={t("playGraphic")} pause={t("pauseGraphic")}/>):<div className="motion-sketch">
      <span>{t(media?"mediaPreview":key==="elasticScale"?"pulsePreview":"preview")}</span>
      {key==="elasticScale" && valid && <span className="motion-period">{Number((1/params[0]).toFixed(3))} s × ∞</span>}
      {media?<div className="motion-strips" aria-hidden="true">{rows.map(row=>{
        const width=Math.max(2,100*row.seconds!/row.until!);
        return <div className="motion-strip" key={row.index}><span>#{row.index}</span><div>
          {Array.from({length:Math.ceil(100/width)},(_,i)=><b key={i} style={{width:width+"%"}}>
            {width>=9?(params[0] && i%2?"◀":"▶"):""}
          </b>)}
        </div></div>;
      })}</div>:<svg viewBox="0 0 300 86" aria-hidden="true" preserveAspectRatio="none">
        <path d="M0 43H300 M75 0V86 M150 0V86 M225 0V86"/>
        {follow&&<path className="motion-reference" d="M0 70H30L140 15H300"/>}
        {valid&&<polyline points={sketch(key,params)}/>}
      </svg>}
    </div>}
    {key==="arrowMotion"?<>
      <ArrowStyles locale={locale} line={params[4]} head={params[5]} update={update}/>
      {field(0,"durationF",10000,100,1,true)}{field(1,"delayF",10000,60,0,true)}
      {field(2,"weightPx",200,25,1)}{field(3,"tipPx",500,80,1)}
    </>:key==="typeMotion"?<>
      {field(0,"perChar",500,15,1,true)}{field(1,"delayF",10000,60,0,true)}
      {choices([t("noCursor"),t("barCursor"),t("lineCursor")],params[2])}
    </>:key==="numberMotion"?<>
      {field(0,"fromNum",9999999,10000,-9999999,false,-10000)}
      {field(1,"toNum",9999999,10000,-9999999,false,-10000)}
      {field(2,"durationF",10000,100,1,true)}{field(3,"digitsNum",4,4,0,true)}
      <label className="graphic-check"><input type="checkbox" checked={!!params[4]} onChange={e=>update(4,e.target.checked?"1":"0")}/>{t("grouping")}</label>
    </>:key==="fadeMotion"?<>
      {field(0,"fadeInF",10000,75,0,true)}{field(1,"fadeOutF",10000,75,0,true)}
    </>:key==="blinkMotion"?<>
      {field(0,"frequency",30)}{field(1,"flashes",10000,20,0,true)}
      {field(2,"lowLevel",100)}{field(3,"duty",99,99,1)}
    </>:media || key==="loopMotion"?choices([t("cycle"),t("ping")],params[0]):
    key==="universalLoop"?<>
      {field(0,"startKey",maxKeys-1,maxKeys-1,1,true)}
      {field(1,"endKey",maxKeys,maxKeys,2,true)}
      {choices([t("cycle"),t("ping")],params[2])}
    </>:key==="stepMotion"?field(0,"steps",10000,24,1,true):
    key==="markerTrigger"?<>
      {field(0,"marker",maxMarkers,maxMarkers,1,true)}
      {field(1,"offset",100000,60,-100000,true,-60)}
    </>:follow?<>{field(1,"delay",100000,60)}{field(2,"power",100)}</>:
    key==="spinMotion"?<>
      {field(0,"speed",36000,720)}
      {choices([t("forward"),t("reverse")],params[1])}
    </>:key==="swingMotion"?<>
      {field(0,"frequency",30)}{field(1,"amplitude",10000,100)}{field(2,"phase",36000,180,-36000,false,-180)}
      {axes>1&&choices([t("all"),"X","Y","Z"].slice(0,axes+1),params[3])}
    </>:key==="elasticScale"?<>
      {field(0,"frequency",30)}{field(1,"elastic",200,100)}{field(2,"phase",36000,180,-36000,false,-180)}
      {choices([t("both"),t("horizontal"),t("vertical"),t("depth")].slice(0,axes+1),params[3])}
    </>:<>
      {field(0,"frequency",30)}
      {key==="wiggle"?field(1,"amplitude",10000,100):field(1,key==="bounceMotion"?"power":"strength",100)}
      {(key==="overshoot"||key==="bounceMotion")&&field(2,"decay",30)}
    </>}
    <div className="layer-options__note">{t(media?"mediaNote":key)}</div>
    <div className="motion-link" data-warning={fixed||undefined}>
      <SlidersHorizontal aria-hidden="true"/><span>{t(media?"mediaControl":hint)}{preserve&&t("preserve")}</span>
    </div>
  </AppDialog>;
}
