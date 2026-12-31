import type { LocalizedActionText } from "../actions/types";
export type LibraryEntry={id:string;name:string;description:string;tags:string;type:string;code:string};
export type LibraryState={schema:1;entries:LibraryEntry[];favorites:string[]};
export const LIBRARY_KEY="nyaworks.expressions.library.v1";
export const emptyLibrary=():LibraryState=>({schema:1,entries:[],favorites:[]});
export function validEntry(v:unknown):v is LibraryEntry {
  const e=v as LibraryEntry;
  return !!e && [e.id,e.name,e.description,e.tags,e.type,e.code].every(s=>typeof s==="string") && e.id.length>0 && e.id.length<=100 && e.name.trim().length>0 && e.name.length<=100 && e.description.length<=2000 && e.tags.length<=500 && e.code.trim().length>0 && e.code.length<=100000 && ["any","scalar","vector","color","text","path"].includes(e.type);
}
export function parseLibrary(text:string):LibraryState {
  const v=JSON.parse(text) as LibraryState;
  if(v?.schema!==1 || !Array.isArray(v.entries) || v.entries.length>500 || !v.entries.every(validEntry) || !Array.isArray(v.favorites) || !v.favorites.every(id=>typeof id==="string") || new Set(v.entries.map(e=>e.id)).size!==v.entries.length)throw Error("libraryInvalid");
  return {schema:1,entries:v.entries.map(e=>({...e})),favorites:[...new Set(v.favorites)]};
}
export function readLibrary(storage:Pick<Storage,"getItem">=localStorage):LibraryState {
  const text=storage.getItem(LIBRARY_KEY);
  return text?parseLibrary(text):emptyLibrary();
}
export function writeLibrary(state:LibraryState,storage:Pick<Storage,"setItem">=localStorage){
  const data=JSON.stringify(state);parseLibrary(data);storage.setItem(LIBRARY_KEY,data);
}
export function mergeLibrary(current:LibraryState,incoming:LibraryState):LibraryState {
  const entries=[...current.entries];
  const remap=new Map<string,string>();
  for(const item of incoming.entries){
    const same=entries.find(e=>e.id===item.id);
    if(same && JSON.stringify(same)===JSON.stringify(item)){remap.set(item.id,same.id);continue;}
    let id=item.id;
    while(builtinLibrary.some(e=>e.id===id) || entries.some(e=>e.id===id))id="custom-"+Date.now()+"-"+Math.random().toString(36).slice(2,9);
    entries.push({...item,id});remap.set(item.id,id);
  }
  if(entries.length>500)throw Error("libraryInvalid");
  return {schema:1,entries,favorites:[...new Set([...current.favorites,...incoming.favorites.map(id=>remap.get(id)||id)])]};
}
const l=(zhCN:string,zhTW:string,en:string,ja:string,ko:string):LocalizedActionText=>({zhCN,zhTW,en,ja,ko});
export const builtinLibrary=[
  {id:"cycle",name:l("关键帧重复","關鍵影格重複","Keyframe cycle","キー反復","키 반복"),type:"numeric",tags:"loop cycle",requirements:"keys",code:'numKeys >= 2 ? loopOut("cycle") : value;'},
  {id:"pingpong",name:l("关键帧往返","關鍵影格往返","Ping-pong","往復","왕복"),type:"numeric",tags:"loop pingpong",requirements:"keys",code:'numKeys >= 2 ? loopOut("pingpong") : value;'},
  {id:"offset",name:l("累加循环","累加循環","Offset loop","オフセットループ","누적 반복"),type:"numeric",tags:"loop offset",requirements:"keys",code:'numKeys >= 2 ? loopOut("offset") : value;'},
  {id:"wiggle",name:l("随机抖动","隨機抖動","Wiggle","ウィグル","흔들기"),type:"numeric",tags:"random wiggle",requirements:"controls",code:"wiggle(3,20);"},
  {id:"random",name:l("固定随机","固定隨機","Stable random","固定ランダム","고정 무작위"),type:"numeric",tags:"seed random",requirements:"controls",code:"seedRandom(index + 1,true);\nvalue + random(-20,20);"},
  {id:"sine",name:l("正弦浮动","正弦浮動","Sine float","正弦波","사인 진동"),type:"numeric",tags:"sine wave",requirements:"controls",code:"value + Math.sin((time-inPoint)*2*Math.PI)*20;"},
  {id:"breath",name:l("呼吸缩放","呼吸縮放","Breathing scale","呼吸スケール","호흡 크기"),type:"scale",tags:"scale pulse",requirements:"controls",code:"value * (1 + Math.sin((time-inPoint)*2*Math.PI)*0.1);"},
  {id:"spin",name:l("持续旋转","持續旋轉","Continuous spin","連続回転","연속 회전"),type:"rotation",tags:"rotation spin",requirements:"controls",code:"value + (time-inPoint)*90;"},
  {id:"delay",name:l("延迟跟随","延遲跟隨","Delayed follow","遅延追従","지연 따라가기"),type:"numeric",tags:"follow delay",requirements:"leader",code:"var leader = thisComp.layer(Math.max(1,index-1));\nleader.transform.position.valueAtTime(time-3*thisComp.frameDuration);"},
  {id:"step",name:l("阶梯采样","階梯取樣","Stepped sampling","コマ落とし","스텝 샘플링"),type:"numeric",tags:"step hold",requirements:"controls",code:"posterizeTime(1/(thisComp.frameDuration*3));\nvalue;"},
  {id:"fade",name:l("淡入淡出","淡入淡出","Fade in/out","フェード","페이드"),type:"opacity",tags:"opacity fade",requirements:"controls",code:"value * Math.min(1,Math.max(0,(time-inPoint)/0.4),Math.max(0,(outPoint-time)/0.4));"},
  {id:"counter",name:l("数字计数","數字計數","Number counter","カウント","숫자 카운터"),type:"text",tags:"text number",requirements:"controls",code:'linear(time,inPoint,inPoint+1,0,100).toFixed(0);'}
] as const;
