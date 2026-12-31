import {useRef,useState} from "react";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";
import type {CompResult} from "../actions/compositions";
import {LayerSections} from "../components/LayerSections";
import {CREATE_TOOLS,creationModifier,useLayerQuickActions} from "../components/LayerQuickTools";
import {useCompositionTools} from "../components/CompositionTools";
import {useLanguage} from "../i18n/LanguageProvider";
import {selectionLocale} from "../i18n/selection";
import {compHints,compText,type CompKey} from "../i18n/compositions";
import {compIcons} from "../icons/actionIcons";
import {layerIcons} from "../icons/layerCreationIcons";
import "./layersPage.css";

export function CompositionsPage(){
  const {copy,languageId}=useLanguage();
  const locale=selectionLocale(languageId);
  const tools=useCompositionTools();
  const {handleLayerAction}=useLayerQuickActions();
  const service=useActionService();
  const [context,setContext]=useState("");
  const hover=useRef(0);
  async function inspect(key:CompKey){
    const id=++hover.current;
    if(key!=="duplicateComp" && key!=="compDuration" && key!=="compFps")return;
    const result=await service.run(compId(key),{composition:{op:"targets"}});
    const data=result.data as CompResult|undefined;
    if(id!==hover.current || !result.success || data?.kind!=="targets")return;
    setContext(compText[data.timeline?"timeline":data.project?"project":"active"][locale]+" · "+data.count+" · "+data.name);
  }
  function clear(){hover.current++;setContext("");}
  function grid(...keys:(CompKey|"precompose"|"unprecompose")[]){
    return <div className="layer-tiles">{keys.map(key=>{
      const label=copy.home.toolLabels[key];
      if(key==="precompose" || key==="unprecompose"){
        const tool=CREATE_TOOLS.find(item=>item.id===key)!;
        const Icon=layerIcons[tool.action];
        return <button key={key} type="button" className="layer-tile" data-home-tool={key} title={copy.home.layerActionTooltips[key]}
          onClick={event=>handleLayerAction(tool.action,creationModifier(tool,event))}><Icon/><span>{label}</span></button>;
      }
      const Icon=compIcons[key];
      return <button key={key} type="button" className="layer-tile" data-home-tool={key} title={compHints[key][locale]}
        disabled={tools.pending} onMouseEnter={()=>inspect(key)} onMouseLeave={clear}
        onClick={event=>{clear();if(key==="workFromKeys" && event.shiftKey)tools.openPadding();else void tools.run(key);}}><Icon aria-hidden="true"/><span>{label}</span></button>;
    })}</div>;
  }
  return <main className="layers-page compositions-page" aria-label={copy.navigation.compositions}>
    <LayerSections composition heading={<><h1>{copy.navigation.compositions}</h1>{context&&<span title={context}>{context}</span>}</>} sections={{
      compCreate:{title:compText.compCreate[locale],content:grid("precompose","unprecompose","duplicateComp","compExport")},
      compCanvas:{title:compText.compCanvas[locale],content:grid("autoCrop","compSize","compFps","compGuides","compOptions")},
      compTiming:{title:compText.compTiming[locale],content:grid("workFromLayers","resetWorkArea","compDuration","workFromKeys","trimWorkArea","endToLayers")},
      compNavigation:{title:compText.compNavigation[locale],content:grid("childComp","parentComp","locateComp","compUsage","sameSourceLayers")}
    }}/>
    {tools.dialog}
  </main>;
}
