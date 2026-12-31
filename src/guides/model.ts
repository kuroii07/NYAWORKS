export type Line={axis:number;pos:number};
export type LayerKind="perspective"|"plane"|"spiral"|"film";
export type Review={selection?:string;targetId?:number;targets?:{id:number;name:string}[];
  kind:"guides";token:string;name:string;width:number;height:number;par:number;count:number;
  lines:(Line & {owned:boolean})[];
  layers:{id:number;type:LayerKind;value:number;completion?:number;name:string;enabled:boolean;locked:boolean}[];
  visible:boolean|null;snap:boolean|null;lock:boolean|null;
};
export type GuideRequest={op:"guideClean"} | {op:"guideTarget";targetId:number} | ({token:string;targetId?:number} & (
  {op:"guideFrame"|"visible"|"snap"|"lock"} | {op:"lines";lines:Line[]} |
  {op:LayerKind;value:number;label:string;control:string} |
  {op:"remove"|"toggle"|"clearGuides";index:number;layer:boolean}
));
export function validGuide(r:any,op?:string){
  if(r?.ok!==true)return false;
  if(op==="guideFrame")return r.kind==="guideFrame" && typeof r.path==="string" && !!r.path;
  if(op==="guideClean")return r.kind==="cleared";
  return r.kind==="guides" && (r.targets===undefined || (Array.isArray(r.targets) &&
    r.targets.every((x:{id:number;name:string})=>x && Number.isSafeInteger(x.id) && x.id>0 && typeof x.name==="string") &&
    r.targets.some((x:{id:number})=>x.id===r.targetId))) && typeof r.token==="string" && !!r.token && typeof r.name==="string" &&
    [r.width,r.height].every(n=>Number.isSafeInteger(n)&&n>0) && Number.isFinite(r.par) && r.par>0 &&
    Number.isSafeInteger(r.count) && r.count>=0 && [r.visible,r.snap,r.lock].every(v=>v===null||typeof v==="boolean") &&
    Array.isArray(r.lines) && r.lines.every((l:Review["lines"][number])=>l && (l.axis===0||l.axis===1) && Number.isFinite(l.pos) && typeof l.owned==="boolean") &&
    Array.isArray(r.layers) && r.layers.every((l:Review["layers"][number])=>l && Number.isSafeInteger(l.id) && l.id>0 && validLayer(l.type,l.value) && (l.completion===undefined||Number.isFinite(l.completion)) && typeof l.name==="string" && typeof l.enabled==="boolean" && typeof l.locked==="boolean");
}
export const presets=["center","thirds","gold","grid","margin","divide","plane","spiral","film"] as const;
export type Preset=typeof presets[number];
export const defaults={cols:6,rows:4,parts:3,axis:1,split:false,px:false,pad:8,left:8,top:8,right:8,bottom:8,plane:0,depth:6,spiral:0,film:1};
export type Settings=typeof defaults;
type Size={width:number;height:number};
export function unique(lines:Line[],existing:Line[],size:Size){
  const key=(l:Line)=>l.axis+"-"+l.pos,used=new Set(existing.map(key));
  return lines.filter(l=>{
    if(!Number.isInteger(l.pos)||l.pos<=0||l.pos>=(l.axis?size.width:size.height)||used.has(key(l)))return false;
    used.add(key(l));return true;
  });
}
export function scaled(lines:Line[],src:Size,dst:Size){
  return lines.map(({axis,pos})=>({axis,pos:Math.round(pos*(axis?dst.width/src.width:dst.height/src.height))}));
}
export function draft(k:Preset,s:Settings,size:Size):Line[]|null{
  if(k==="plane" && s.plane===0 && !validLayer("perspective",s.depth))return null;
  const lines:Line[]=[];
  for(const axis of [1,0]){
    const length=axis?size.width:size.height;
    const add=(p:number)=>lines.push({axis,pos:Math.round(p*length)});
    if(k==="gold"){add(.5*(3-Math.sqrt(5)));add(.5*(Math.sqrt(5)-1));}
    if(k==="margin"){
      const [a,b]=!s.split?[s.pad,s.pad]:axis?[s.left,s.right]:[s.top,s.bottom];
      const unit=s.px?length:100;
      if(![a,b].every(n=>Number.isFinite(n)&&n>=0&&n<unit/2))return null;
      add(a/unit);add(1-b/unit);
    }
    const n=k==="center"?2:k==="thirds"?3:k==="grid"?(axis?s.cols:s.rows):k==="divide"&&axis===s.axis?s.parts:undefined;
    if(n!==undefined){
      if(!Number.isInteger(n)||n<2||n>(k==="grid"?32:99))return null;
      for(let i=1;i<n;i++)add(i/n);
    }
  }
  return unique(lines,[],size);
}
export function spiral(w:number,h:number,corner:number){
  const pts=Array.from({length:361},(_,i)=>{
    const a=i*Math.PI/60+(w<h?Math.PI/2:0),r=Math.pow((1+Math.sqrt(5))/2,-i/30);
    return [Math.cos(a)*r,Math.sin(a)*r];
  });
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys),scale=Math.min(w/dx,h/dy);
  const x0=Math.min(...xs),y0=Math.min(...ys);
  return pts.map(([x,y])=>[w/2+(x-x0-dx/2)*scale*([0,3].includes(corner)?1:-1),
    h/2+(y-y0-dy/2)*scale*(corner<2?1:-1)]);
}

function validLayer(kind:LayerKind,n:number){
  if(!Number.isInteger(n))return false;
  switch(kind){
    case "perspective":return n>=2&&n<=12;
    case "plane":return n>=0&&n<=2;
    case "spiral":return n>=0&&n<=3;
    case "film":return n===0||n===1;
    default:return false;
  }
}
export function matteHeight(h:number,completion:number){
  return h/2*Math.min(1,Math.abs(completion-100)/100);
}
export function perspective(w:number,h:number,depth:number){
  if(!validLayer("perspective",depth))return null;
  const frames=Array.from({length:depth+1},(_,i)=>{
    const s=1/(1+i*.68);
    return {x:w*(1-s)/2,y:h*(1-s)/2,width:w*s,height:h*s};
  });
  const rays:number[][]=[];
  for(let i=0;i<6;i++){
    const f=i/6;
    rays.push([w*f,0],[w*(1-f),h],[0,h*f],[w,h*(1-f)]);
  }
  return {frames,rays};
}
