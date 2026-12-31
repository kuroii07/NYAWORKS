import {useState} from "react";
import {CaretLeft,CaretRight,CopySimple,PencilSimple,Plus,PushPin,Trash} from "@phosphor-icons/react";
import {AppDialog} from "../components/AppDialog";
import {SettingSelect} from "../components/SettingSelect";
import {cropText} from "../autoCrop/copy";
import {sizeText} from "./copy";
import {catalog,type Locale,type Page,type Preferences,type Preset} from "./presets";
import {validLabel,validSize,type Size} from "./model";

type PagerProps={pages:Page[];page:Page;locale:Locale;go:(key:string)=>void};
export function PresetPager({pages,page,locale,go}:PagerProps){
  const index=pages.indexOf(page);
  function step(delta:number){go(pages[(index+delta+pages.length)%pages.length].key);}
  return <div className="sz-pager" onKeyDown={e=>{
    if(e.key==="ArrowLeft" || e.key==="ArrowRight"){
      e.preventDefault();step(e.key==="ArrowLeft"?-1:1);
    }
  }}>
    <button aria-label={sizeText.prev[locale]} title={sizeText.prev[locale]} onClick={()=>step(-1)}><CaretLeft size={15}/></button>
    <SettingSelect value={page.key} title={page.title} ariaLabel={sizeText.group[locale]}
      options={pages.map(p=>({value:p.key,label:p.title}))} onChange={go}/>
    <span aria-live="polite">{index+1} / {pages.length}</span>
    <button aria-label={sizeText.next[locale]} title={sizeText.next[locale]} onClick={()=>step(1)}><CaretRight size={15}/></button>
  </div>;
}

type Props=PagerProps & {prefs:Preferences;size:Size;quick:boolean;close:()=>void;
  save:(prefs:Preferences,selected?:Preset)=>void};
export function PresetManager({prefs,page,pages,go,locale,size,quick,close,save}:Props){
  const t=(k:keyof typeof sizeText)=>sizeText[k][locale];
  const {categories,all}=catalog(prefs,locale);
  const [storageError,report]=useState(false);
  const [draft,setDraft]=useState<Preset|null>(()=>quick?create():null);
  const [category,nameGroup]=useState("");
  const pinned=(id:string)=>prefs.pinned.includes(id);
  function create(p?:Preset):Preset{
    const base=p||size;
    return {width:base.width,height:base.height,label:p?.user?p.label:"",user:true,id:p?.user?p.id:"",
      group:p?.user?p.group:page.group==="common"?"custom":page.group};
  }
  function start(p?:Preset){setDraft(create(p));nameGroup("");report(false);}
  function persist(next:Preferences,selected?:Preset){
    try{save(next,selected);report(false);}
    catch{report(true);}
  }
  function back(){
    if(!draft || quick)close();
    else{setDraft(null);report(false);}
  }
  const problem=storageError?<div role="alert" className="sz-warn">{t("storage")}</div>:null;
  if(draft){
    const item=draft;
    const label=item.label.trim(),newGroup=item.group==="new",group=newGroup?"@"+category.trim():item.group;
    const error=!validSize(item)?t("invalid"):label && !validLabel(label)?t("badName"):
      newGroup && [t("common"),...categories.map(c=>c.label)].includes(category.trim())?t("duplicateGroup"):
      label && all.some(p=>p.group===group && p.id!==item.id && p.label===label)?t("duplicate"):"";
    const ready=!!label && (!newGroup || !!category.trim()) && !error;
    function commit(){
      if(!ready)return;
      const p={...item,group,label,id:item.id||"user-"+Date.now()};
      const custom=item.id?prefs.custom.map(old=>old.id===p.id?p:old):[...prefs.custom,p];
      persist({...prefs,custom},p);
    }
    function field(key:"width"|"height"){
      return <label>{t(key)}<input type="number" min={4} max={30000} step={1} aria-label={t(key)}
        value={item[key]||""} onFocus={e=>e.target.select()} onChange={e=>setDraft({...item,[key]:Number(e.target.value)})}/></label>;
    }
    return <AppDialog className="layer-options sz-dialog" title={t(item.id?"edit":"add")} onClose={back}
      secondaryAction={{label:cropText.cancel[locale],onClick:back}}
      primaryAction={{label:t("save"),onClick:commit,disabled:!ready}}>
      <div className="sz-form" onKeyDown={e=>{if(e.key==="Enter" && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing)commit();}}>
        <label>{t("name")}<input autoFocus placeholder={t("name")} aria-label={t("name")} maxLength={40} value={item.label}
          onChange={e=>setDraft({...item,label:e.target.value})}/></label>
        <div className="sz-dims">{field("width")}<span>×</span>{field("height")}</div>
        <div>{t("group")}<SettingSelect ariaLabel={t("group")} value={item.group}
          options={[...categories,{value:"new",label:"+ "+t("addGroup")}]}
          onChange={group=>setDraft({...item,group})}/></div>
        {newGroup && <input aria-label={t("groupName")} placeholder={t("groupName")} maxLength={24}
          value={category} onChange={e=>nameGroup(e.target.value)}/>}
        {error && <div role="alert" className="sz-warn">{error}</div>}
        {problem}
      </div>
    </AppDialog>;
  }
  return <AppDialog className="layer-options sz-dialog" title={t("manage")} onClose={close}
    secondaryAction={{label:t("finish"),onClick:close}} primaryAction={{label:t("add"),onClick:()=>start()}}>
    <div className="sz-manage">
      <PresetPager {...{pages,page,locale,go}}/>
      {problem}
      {page.items.map(p=><div key={p.id} className="sz-line">
        <span title={p.label}><b>{p.label}</b> {p.width} × {p.height}</span>
        <button title={t(pinned(p.id)?"unpin":"favorite")} aria-label={t(pinned(p.id)?"unpin":"favorite")+" "+p.label}
          aria-pressed={pinned(p.id)} onClick={()=>persist({...prefs,pinned:pinned(p.id)?
            prefs.pinned.filter(id=>id!==p.id):[p.id,...prefs.pinned]})}>
          <PushPin weight={pinned(p.id)?"fill":"regular"} size={14}/></button>
        <button title={t(p.user?"edit":"clone")} aria-label={t(p.user?"edit":"clone")+" "+p.label} onClick={()=>start(p)}>
          {p.user?<PencilSimple size={14}/>:<CopySimple size={14}/>}</button>
        {p.user && <button title={t("remove")} aria-label={t("remove")+" "+p.label}
          onClick={()=>persist({custom:prefs.custom.filter(s=>s.id!==p.id),pinned:prefs.pinned.filter(id=>id!==p.id)})}><Trash size={14}/></button>}
      </div>)}
      {prefs.pinned.length>0 && <button onClick={()=>persist({...prefs,pinned:[]})}>{t("reset")}</button>}
    </div>
  </AppDialog>;
}

export function AddPreset({locale,open}:{locale:Locale;open:()=>void}){
  return <button title={sizeText.add[locale]} aria-label={sizeText.add[locale]} onClick={open}><Plus size={15}/></button>;
}
