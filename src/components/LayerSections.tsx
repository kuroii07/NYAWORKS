import {useLayoutEffect, useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent} from "react";
import {MagnifyingGlass, X, ArrowsInLineVertical, ArrowsOutLineVertical, CaretDown, DotsSixVertical, House, Minus, SlidersHorizontal, PencilSimple, BookmarksSimple, Trash} from "@phosphor-icons/react";
import type {MarkerShortcut} from "../actions/layerTools";
import {sectionText,connectionCopy,markerCopy,mirrorCopy} from "../i18n/layerTools";
import {getPointerAutoScrollDelta, hasPointerDragExceededThreshold} from "../interactions/pointerReorder";
import {getActiveHomeLayout} from "../settings/homeSettingsStorage";
import {useSettings} from "../settings/SettingsProvider";
import {isHomeFavorite, toggleHomeFavorite} from "../homeLayouts/layoutOperations";
import {isKnownHomeToolId} from "../homeLayouts/catalog";
import {useToast} from "../notifications/ToastProvider";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {layerPageCopy} from "../i18n/layerPage";
import type {ToolId} from "../i18n/types";
import {CompactActionMenu} from "./CompactActionMenu";

const layerDefaults=["manage","display","order","time","transform","arrangement","properties","create","spatial"] as const;
const animationDefaults=["keyframes","curves","motion","loops","graphics","expressions","cleanup"] as const;
const compositionDefaults=["compCreate","compCanvas","compTiming","compNavigation"] as const;
export type SectionId=typeof compositionDefaults[number] | typeof layerDefaults[number] | typeof animationDefaults[number];
type Layout={order:SectionId[]; collapsed:SectionId[]};
function readLayout(storageKey:string,defaults:readonly SectionId[]):Layout {
  try {
    const stored=JSON.parse(window.localStorage.getItem(storageKey) || "{}");
    const valid=(items:unknown):SectionId[]=>Array.isArray(items)
      ? items.filter((v,i)=>defaults.includes(v) && items.indexOf(v)===i) : [];
    const order=valid(stored.order);
    if(order.includes("compCreate") && !order.includes("compCanvas"))order.splice(order.indexOf("compCreate")+1,0,"compCanvas");
    if (!order.includes("time") && order.includes("order")) order.splice(order.indexOf("order")+1,0,"time");
    if (!order.includes("arrangement") && order.includes("transform")) order.splice(order.indexOf("transform")+1,0,"arrangement");
    if (!order.includes("properties") && order.includes("arrangement")) order.splice(order.indexOf("arrangement")+1,0,"properties");
    return {order:order.concat(defaults.filter(id=>!order.includes(id))),collapsed:valid(stored.collapsed)};
  } catch {return {order:[...defaults],collapsed:[]};}
}

type Drop={source:SectionId; target:SectionId; after:boolean};
type Section={title:string; content:ReactNode};

type SectionProps = {composition:true;animation?:false;sections:Record<typeof compositionDefaults[number],Section>} |
  {composition?:false;animation:true;sections:Record<typeof animationDefaults[number],Section>} |
  {composition?:false;animation?:false;sections:Record<typeof layerDefaults[number],Section>;onConnection:()=>void;onMirror:()=>void;onMarker:(mode:MarkerShortcut)=>void};
const aliases:Record<string,string>={
  compUsage:"查找引用 被谁使用 引用位置 used in find uses",
  sameSourceLayers:"同一预合成 选择实例 相同来源 same source",
  compOptions:"同步设置 同步合成设置 匹配规格 复制合成参数 sync settings 合成设置 起始时间码 起始帧 时间尺归零 start timecode start frame 背景色 快门角度 相位 运动模糊 帧混合 保留帧率 分辨率 shutter motion blur frame blending",
  trimWorkArea:"修剪合成 截取片段 只保留工作区 trim comp to work area",
  endToLayers:"时长匹配选层 去尾 裁到出点 match duration to layers",
  workFromKeys:"关键帧范围 预览动效 选关键帧设工作区 work area to keys",
  compGuides:"中心线 九宫格 黄金分割 安全边距 等分线 3D透视 螺旋线 电影遮幅 guides grid safe margins",
  compExport:"合成转工程 导出合成 精简工程 导出项目 收集素材 AEP collect files export project",
  compFps:"帧速率 帧率 FPS frame rate",compSize:"横转竖 横版 竖版 方版 改尺寸 画布大小 比例 resize comp size portrait square",
  autoCrop:"自动裁切 去透明边 自动裁剪 auto crop autocrop",
  duplicateComp:"深度复制 独立复制 独立副本 deep duplicate independent copy",
  precompose:"逐层预合成 裁切预合成 保留完整时长 打包",unprecompose:"拆包 解除预合成",compDuration:"批量改时长 增减帧",parentComp:"回上级 返回来源",
  removeEffects:"删除插件 清除效果 remove effects",resetTransforms:"删除变换 复位 reset",batchCleanup:"删除所有 综合清理 delete all",
  expressionLibrary:"表达式 收藏 代码 模板 library snippets favorites",locateExpressions:"报错 错误 定位 diagnostics error",repairExpressions:"修复 错误 repair fix",bakeExpressions:"烘焙 转换 表达式 bake convert keys",isolatePaths:"蒙版 运动路径 形状路径 focus isolate paths mask",
  offset:"错帧 錯幀 图层交错 stagger",staggerKeys:"错帧 錯幀 stagger",copyKeys:"粘贴 粘貼 节奏 paste timing",
  curveKeys:"缓动 緩動 easing graph",wiggle:"摇晃 晃动 摇动 shake jitter",overshoot:"回弹 反弹过冲 bounce inertia",
  bounceMotion:"落地 跳跃 bounce",spinMotion:"自转 旋转 spin rotate",swingMotion:"摇摆 振荡 swing",followMotion:"拖尾 跟随 delay follow",
  elasticScale:"缩放弹性 循环 拉伸 压缩 上下 左右 spring pulse",separateDimensions:"分离尺寸 独立轴 位置 缩放 separate dimensions",universalLoop:"指定区间 循环 视频 动图 GIF 素材 预合成 时间重映射 cycle pingpong footage video",stepMotion:"阶梯 抽帧 定格 stop motion",markerTrigger:"标记 触发 触发器 marker trigger",
  transferExpressions:"复制表达式 粘贴表达式 copy paste expression",switchExpressions:"开启 关闭 表达式 开关 启用禁用 旁路恢复 全部启用 全部禁用 恢复原状态 enable disable bypass restore",removeExpressions:"清除表达式 删除代码 delete remove",
  arrowMotion:"箭头 路径 蒙版 arrow path",typeMotion:"打字机 文字 光标 typing",numberMotion:"金额 百分比 计数 数字 counter",fadeMotion:"渐显 淡入 淡出 不透明度 fade",blinkMotion:"闪烁 明暗 blink flash",
  loopMotion:"loopmaster pingpong cycle 重复",linkParent:"父子 parent", unlinkParent:"解除父子 unparent"
};
export function LayerSections(props:SectionProps & {heading:ReactNode;refresh?:ReactNode}) {
  const sections:Partial<Record<SectionId,Section>>=props.sections;
  const storageKey=props.composition?"nyaworks.compositions.sections.v1":props.animation?"nyaworks.animation.sections.v1":"nyaworks.layers.sections.v1";
  const {languageId,copy}=useLanguage();
  const locale=selectionLocale(languageId);
  const {homeSettings,updateHomeSettings}=useSettings();
  const {toast}=useToast();
  const [layout,setLayout]=useState(()=>readLayout(storageKey,props.composition?compositionDefaults:props.animation?animationDefaults:layerDefaults));
  const [drop,setDrop]=useState<Drop|null>(null);
  const [menu,setMenu]=useState<{id:ToolId;anchor:HTMLElement}|null>(null);
  const container=useRef<HTMLDivElement>(null);
  const stopDrag=useRef<(()=>void)|null>(null);
  const suppressClick=useRef(false);
  const [query,setQuery]=useState<string|null>(null);
  const [temporary,setTemporary]=useState<SectionId[]>([]);
  const [matches,setMatches]=useState<SectionId[]>([]);
  const search=query?.trim().toLowerCase() || "";
  const visible=search?layout.order.filter(id=>matches.includes(id)):layout.order;
  const folded=search?temporary:layout.collapsed;
  const anyOpen=visible.some(id=>!folded.includes(id));
  const toggleLabel=(anyOpen?sectionText.fold:sectionText.expand)[locale];
  const searchLabel=(query===null?sectionText.search:sectionText.exit)[locale];
  function filter(text:string|null){
    setQuery(text);
    setTemporary([]);
    if(container.current?.parentElement)container.current.parentElement.scrollTop=0;
  }
  function fold(ids:SectionId[]){
    if(search)setTemporary(ids);
    else setLayout(prev=>({...prev,collapsed:ids}));
  }
  // Index the actual localized buttons, including the nested creation and spatial grids.
  useLayoutEffect(()=>{
    const ids:SectionId[]=[];
    container.current!.querySelectorAll<HTMLElement>("[data-layer-section]").forEach(group=>{
      const id=group.dataset.layerSection as SectionId;
      const whole=sections[id]!.title.toLowerCase().includes(search) && (id!=="spatial" || ![copy.home.anchorLabel,copy.home.alignLabel].some(s=>s.toLowerCase().includes(search)));
      let found=false;
      group.querySelectorAll<HTMLElement>("button[data-home-tool]").forEach(button=>{
        const key=button.dataset.homeTool!;
        const cell=button.closest(".create-tool-cell") || button;
        const label=button.closest(".layer-spatial > div")?.querySelector("h3")?.textContent;
        const text=[label,button.textContent,button.title,button.getAttribute("aria-label"),key,aliases[key]].join(" ").toLowerCase();
        const hit=!search || whole || text.includes(search);
        cell.toggleAttribute("data-filtered",!hit);
        if(hit)found=true;
      });
      const grids=group.querySelectorAll(".layer-spatial > div");
      grids.forEach(grid=>{
        grid.toggleAttribute("data-filtered",!!search && !grid.querySelector("[data-home-tool]:not([data-filtered])"));
      });
      if(grids.length)group.querySelector(".layer-spatial")!.toggleAttribute("data-single",Array.from(grids).filter(grid=>!grid.hasAttribute("data-filtered")).length===1);
      if(found)ids.push(id);
    });
    setMatches(ids);
  },[search,languageId,layout.order]);
  const pinned=menu && isHomeFavorite(getActiveHomeLayout(homeSettings),menu.id);
  useEffect(()=>{
    try {window.localStorage.setItem(storageKey,JSON.stringify(layout));} catch { /* In-memory layout remains usable. */ }
  },[layout]);
  useEffect(()=>()=>stopDrag.current?.(),[]);

  function reorder({source,target,after}:Drop) {
    if (source===target) return;
    setLayout(prev=>{
      const order=prev.order.filter(id=>id!==source);
      order.splice(order.indexOf(target)+Number(after),0,source);
      return {...prev,order};
    });
  }

  function begin(event:ReactPointerEvent<HTMLElement>,source:SectionId) {
    if (event.button!==0 || stopDrag.current) return;
    const list=container.current!;
    const scroller=list.closest<HTMLElement>(".layers-page");
    const pointer=event.pointerId;
    const origin={x:event.clientX,y:event.clientY};
    const header=event.currentTarget;
    const cards=Array.from(list.querySelectorAll<HTMLElement>("[data-layer-section]:not([hidden])"));
    let dragging=false, y=origin.y, frame=0;
    let current:Drop|null=null;
    suppressClick.current=false;
    function locate() {
      const card=cards.find(node=>y<node.getBoundingClientRect().bottom) ?? cards[cards.length-1];
      const rect=card.getBoundingClientRect();
      const target=card.dataset.layerSection as SectionId;
      const after=y>=rect.top+rect.height/2;
      if (current?.target===target && current.after===after) return;
      current={source,target,after};
      setDrop(current);
    }
    function scroll() {
      frame=0;
      if (!dragging || !scroller) return;
      const delta=getPointerAutoScrollDelta(y,scroller.getBoundingClientRect());
      if (!delta) return;
      const before=scroller.scrollTop;
      scroller.scrollTop+=delta;
      if (before!==scroller.scrollTop) {
        locate();
        frame=requestAnimationFrame(scroll);
      }
    }
    function move(e:PointerEvent) {
      if (e.pointerId!==pointer) return;
      y=e.clientY;
      if (!dragging) {
        if (!hasPointerDragExceededThreshold(origin,{x:e.clientX,y},6)) return;
        dragging=true;
        suppressClick.current=true;
        header.setPointerCapture?.(pointer);
      }
      e.preventDefault();
      locate();
      if (!frame && scroller) frame=requestAnimationFrame(scroll);
    }
    function stop() {
      dragging=false;
      if (frame) cancelAnimationFrame(frame);
      if (header.hasPointerCapture?.(pointer)) header.releasePointerCapture(pointer);
      stopDrag.current=null;
      setDrop(null);
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",up);
      window.removeEventListener("pointercancel",stop);
      window.removeEventListener("blur",stop);
      window.removeEventListener("keydown",escape);
    }
    function up(e:PointerEvent) {
      if (e.pointerId!==pointer) return;
      if (dragging && current) reorder(current);
      stop();
    }
    function escape(e:KeyboardEvent) { if(e.key==="Escape") stop(); }
    stopDrag.current=stop;
    window.addEventListener("pointermove",move);
    window.addEventListener("pointerup",up);
    window.addEventListener("pointercancel",stop);
    window.addEventListener("blur",stop);
    window.addEventListener("keydown",escape);
  }

  return <>
    <header className="layers-heading">
      {query===null?props.heading:<input autoFocus type="search" placeholder={sectionText.search[locale]} aria-label={sectionText.search[locale]}
        value={query} onChange={e=>filter(e.target.value)}
        onKeyDown={e=>{if(e.key==="Escape" && !e.nativeEvent.isComposing){e.preventDefault();filter(null);}}}/>}
      <div className="layers-controls">
        {props.refresh}
        <button type="button" title={searchLabel} aria-label={searchLabel} aria-expanded={query!==null} onClick={()=>filter(query===null?"":null)}>
          {query===null?<MagnifyingGlass/>:<X/>}
        </button>
        <button type="button" title={toggleLabel} aria-label={toggleLabel} disabled={!visible.length} onClick={()=>fold(anyOpen?visible:[])}>
          {anyOpen?<ArrowsInLineVertical/>:<ArrowsOutLineVertical/>}
        </button>
      </div>
    </header>
    {search && !visible.length && <p role="status">{sectionText.empty[locale]}</p>}
    <div className="layer-sections" data-dragging={!!drop || undefined} ref={container} onContextMenu={event=>{
    const anchor=(event.target as Element).closest<HTMLElement>("button[data-home-tool]");
    const id=anchor?.dataset.homeTool;
    if (!anchor || !isKnownHomeToolId(id)) return;
    event.preventDefault();
    setMenu({id,anchor});
  }}>
    {layout.order.map(id=>{
      const collapsed=folded.includes(id);
      const {title,content}=sections[id]!;
      return <details key={id} hidden={!visible.includes(id)} className="layer-group" open={!collapsed} data-layer-section={id}
        data-moving={drop?.source===id || undefined}
        data-insert={drop?.target===id && drop.source!==id ? drop.after?"after":"before" : undefined}>
        <summary onPointerDown={event=>begin(event,id)} onClick={event=>{
          event.preventDefault();
          if (suppressClick.current && event.detail!==0) return;
          fold(collapsed ? folded.filter(v=>v!==id) : [...folded,id]);
        }} onKeyDown={event=>{
          if (!event.altKey || (event.key!=="ArrowUp" && event.key!=="ArrowDown")) return;
          event.preventDefault();
          const after=event.key==="ArrowDown";
          const target=visible[visible.indexOf(id)+(after?1:-1)];
          if (target) reorder({source:id,target,after});
        }}>
          <span>{title}</span>
          {layout.order.length>1 && <span className="layer-grip" title={layerPageCopy.drag[locale]}><DotsSixVertical aria-hidden="true"/></span>}
          <CaretDown className="layer-caret" aria-hidden="true"/>
        </summary>
        {content}
      </details>;
    })}
    {menu && <CompactActionMenu open anchorElement={menu.anchor} ariaLabel={copy.home.toolLabels[menu.id]}
      onClose={()=>setMenu(null)} items={[{
        id:"home-favorite", icon:pinned?Minus:House, label:(pinned?layerPageCopy.unpin:layerPageCopy.pin)[locale],
        onSelect:()=>{
          updateHomeSettings(toggleHomeFavorite(homeSettings,menu.id));
          toast.success((pinned?layerPageCopy.unpinned:layerPageCopy.pinned)[locale],{duration:1600});
        }
      },...(!props.animation && !props.composition && menu.id==="mirrorLayers" ? [{
        id:"mirror-settings",icon:SlidersHorizontal,label:mirrorCopy.settings[locale],onSelect:props.onMirror
      }] : []),...(!props.animation && !props.composition && menu.id==="connectLayers" ? [{
        id:"connection-settings",icon:SlidersHorizontal,label:connectionCopy.settings[locale],onSelect:props.onConnection
      }] : []),...(!props.animation && !props.composition && menu.id==="addMarker" ? (["edit","batch","remove"] as const).map(mode=>({
        id:"marker-"+mode,icon:mode==="edit"?PencilSimple:mode==="batch"?BookmarksSimple:Trash,
        label:markerCopy[mode][locale],danger:mode==="remove",onSelect:()=>props.onMarker(mode)
      })) : [])]}/>}
  </div></>;
}
