import {compLabels,compHints,type CompKey} from "../../i18n/compositions";
import type {NyaActionDefinition} from "../types";
export const compKeys=Object.keys(compLabels) as CompKey[];
export const isCompKey=(key:unknown):key is CompKey=>compKeys.some(id=>id===key);
export const compId=(key:CompKey)=>"composition."+key;
export const compForId=(id?:string)=>compKeys.find(key=>compId(key)===id);
export const compDefinitions:NyaActionDefinition[]=compKeys.map(key=>({
  id:compId(key),title:compLabels[key],description:compHints[key],icon:compId(key),
  category:"composition",requirements:["host"],supportsPie:false,
  execute:{type:"host",command:"runComposition",payload:{key}},
  undoPolicy:["compExport","parentComp","childComp","locateComp","compUsage","sameSourceLayers"].includes(key)?"none":"host-undo-group"
}));
