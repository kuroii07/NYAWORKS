import {keyOf,standard,validLabel,validSize,type Spec} from "./model";
import {sizeText} from "./copy";
import type {LocalizedActionText} from "../actions/types";

export type Preset=Spec & {id:string;group:string;user?:boolean};
export type Preferences={custom:Preset[];pinned:string[]};
export type Page={key:string;group:string;title:string;items:Preset[]};
export const storageKey="nyaworks.compSize.v2";
const groups=["hd","qhd","uhd","domestic","overseas","custom"] as const;
const pageSize=6;
const canonical=(width:number,height:number,label:string,group:string):Preset=>
  ({width,height,label,group,id:keyOf({width,height})});
export const common=standard.map((s,i)=>canonical(s.width,s.height,s.ratio,i===5?"uhd":"hd"));

// The square uses the shorter edge of each landscape preset.
function formats(group:string,side:number){
  const wide=side*16/9;
  return [
    canonical(wide,side,"16:9",group),canonical(side,wide,"9:16",group),
    canonical(side,side,"1:1",group),canonical(side,side*5/4,"4:5",group),
    canonical(side,side*4/3,"3:4",group),canonical(side*4/3,side,"4:3",group)
  ];
}
const resolutions=[...formats("hd",1080),...formats("qhd",1440),...formats("uhd",2160)];
export type Locale=keyof LocalizedActionText;
export function catalog(prefs:Preferences,locale:Locale){
  const t=(key:keyof typeof sizeText)=>sizeText[key][locale];
  // Platform cards are starting layouts. Shared sizes still generate just one output.
  const platforms:Preset[]=[
    {id:"douyin",label:t("douyin"),width:1080,height:1920,group:"domestic"},
    {id:"bili",label:t("bili"),width:1920,height:1080,group:"domestic"},
    {id:"red",label:t("red"),width:1080,height:1440,group:"domestic"},
    {id:"channels",label:t("channels"),width:1080,height:1920,group:"domestic"},
    {id:"kuaishou",label:t("kuaishou"),width:1080,height:1920,group:"domestic"},
    {id:"bili4k",label:t("bili")+" 4K",width:3840,height:2160,group:"domestic"},
    {id:"youtube",label:"YouTube",width:1920,height:1080,group:"overseas"},
    {id:"shorts",label:"Shorts",width:1080,height:1920,group:"overseas"},
    {id:"tiktok",label:"TikTok",width:1080,height:1920,group:"overseas"},
    {id:"reels",label:"Reels",width:1080,height:1920,group:"overseas"},
    {id:"instagram",label:"IG 4:5",width:1080,height:1350,group:"overseas"},
    {id:"igSquare",label:"IG 1:1",width:1080,height:1080,group:"overseas"}
  ];
  const all=[...resolutions,...platforms,...prefs.custom];
  const byId=new Map(all.map(p=>[p.id,p]));
  const pins=prefs.pinned.map(id=>byId.get(id)).filter((p):p is Preset=>!!p);
  const favorites=[...pins,...common.filter(p=>!prefs.pinned.includes(p.id))].slice(0,Math.max(pageSize,pins.length));
  const categories=[...groups.map(g=>({value:String(g),label:t(g)})),
    ...Array.from(new Set(prefs.custom.map(p=>p.group).filter(g=>g.startsWith("@"))),value=>({value,label:value.slice(1)}))];
  const pages:Page[]=[];
  function append(group:string,label:string,items:Preset[]){
    for(let i=0;i<Math.max(1,items.length);i+=pageSize){
      pages.push({key:group+":"+i,group,title:label+(items.length>pageSize?" · "+(1+i/pageSize):""),items:items.slice(i,i+pageSize)});
    }
  }
  append("common",t("common"),favorites);
  for(const category of categories)append(category.value,category.label,all.filter(p=>p.group===category.value));
  return {all,byId,pages,categories};
}

export function readPresets():Preferences{
  try{
    const raw=localStorage.getItem(storageKey);
    const data=JSON.parse(raw??localStorage.getItem("nyaworks.compSize.v1")??"null");
    const custom:Preset[]=[],ids=new Set<string>();
    const legacy=new Map<string,string>();
    if(Array.isArray(data?.custom))for(const s of data.custom){
      if(!validSize(s) || !validLabel(s.label))continue;
      const id=raw===null?"user-"+keyOf(s):s.id;
      if(typeof id!=="string" || !/^user-[\w-]+$/.test(id) || ids.has(id))continue;
      const group=typeof s.group==="string" && (groups.some(g=>g===s.group) || /^@.{1,24}$/.test(s.group))?s.group:"custom";
      custom.push({id,width:s.width,height:s.height,label:s.label,group,user:true});
      ids.add(id);legacy.set(keyOf(s),id);
    }
    const pinned:string[]=Array.isArray(data?.pinned)?data.pinned.filter((id:unknown)=>typeof id==="string"):[];
    return {custom,pinned:[...new Set(pinned.map(id=>raw===null?legacy.get(id)??id:id))]};
  }catch{return {custom:[],pinned:[]};}
}
