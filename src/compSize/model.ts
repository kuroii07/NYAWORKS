export type Size={width:number;height:number};
export type Spec=Size&{label:string};
export type SizeRow=Size & import('../actions/compositions').DurationRow & {id:number;name:string;par:number;refs:number;blocked:string};
export type SizeReview={selection?:string;kind:"size";rows:SizeRow[];project:boolean;skipped:number;token:string;media:Size|null};
export type Mode="fit"|"fill"|"canvas";
export type SizeRequest={op:"resize";token:string;sizes:Spec[];anchor:number;mode:Mode;original:boolean};
export const keyOf=({width,height}:Size)=>width+"x"+height;
export function validSize(s:Size){
  return !!s && [s.width,s.height].every(n=>Number.isInteger(n) && n>=4 && n<=30000);
}
export function validTiming(c:import('../actions/compositions').DurationRow){
  return c && Number.isSafeInteger(c.id) && c.id>0 && typeof c.name==='string' && Number.isFinite(c.seconds) && c.seconds>0 && Number.isFinite(c.frame) && c.frame>0 &&
    Array.isArray(c.layers) && c.layers.every(l=>l && typeof l.name==='string' && Number.isSafeInteger(l.index) && l.index>0 && Number.isFinite(l.end));
}
export function validSizeReview(r:SizeReview){
  return typeof r.token==="string" && /^\d+-\d+$/.test(r.token) && typeof r.project==="boolean" &&
    Number.isSafeInteger(r.skipped) && r.skipped>=0 && (r.media===null || validSize(r.media)) &&
    Array.isArray(r.rows) && r.rows.length>0 && r.rows.every(c=>validSize(c) && validTiming(c) && Number.isSafeInteger(c.id) && c.id>0 &&
      typeof c.name==="string" && Number.isFinite(c.par) && c.par>0 && Number.isSafeInteger(c.refs) && c.refs>=0 && typeof c.blocked==="string");
}
export function placement(src:Size,dest:Size,mode:Mode,anchor:number){
  const scale=mode==="canvas"?1:Math[mode==="fit"?"min":"max"](dest.width/src.width,dest.height/src.height);
  const width=src.width*scale,height=src.height*scale;
  return {width,height,scale,x:(dest.width-width)*(anchor%3)/2,y:(dest.height-height)*Math.floor(anchor/3)/2};
}
export const standard=[
  {width:1920,height:1080,ratio:"16:9"},
  {width:1080,height:1920,ratio:"9:16"},
  {width:1080,height:1080,ratio:"1:1"},
  {width:1080,height:1350,ratio:"4:5"},
  {width:1080,height:1440,ratio:"3:4"},
  {width:3840,height:2160,ratio:"4K"}
];
export function validLabel(s:string){
  return typeof s==="string" && !!s.trim() && s.length<=40 && !/[\\/:*?"<>|\x00-\x1f]/.test(s);
}
