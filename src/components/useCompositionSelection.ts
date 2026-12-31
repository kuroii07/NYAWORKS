import {useEffect,useRef} from "react";
import {useActionService} from "../actions/ActionServiceProvider";
import {compId} from "../actions/definitions/compositions";

type Tool="compOptions"|"trimWorkArea"|"endToLayers"|"compUsage"|"compSize"|"compFps"|"compDuration"|"compExport"|"compGuides"|"autoCrop";

// The initial stamp travels with the review so a change before the first tick is visible.
// Keep one probe in flight and discard replies from a previous review or a closed dialog.
export function useCompositionSelection(tool:Tool,stamp:string|undefined,paused:boolean,refresh:(next:string)=>void){
  const service=useActionService();
  const latest=useRef(refresh);
  latest.current=refresh;
  const probing=useRef(false);
  useEffect(()=>{
    if(!stamp || paused)return;
    let live=true,timer:number;
    async function check(){
      window.clearTimeout(timer);
      if(!live || document.hidden)return;
      if(!probing.current){
        probing.current=true;
        try{
          const result=await service.run(compId(tool),{composition:{op:"selection"}});
          const next=(result.data as {selection?:string}|undefined)?.selection;
          if(live && !document.hidden && result.success && next && next!==stamp)latest.current(next);
        }catch{/* AE may be busy with a modal command. Retry on the next tick. */}
        finally{probing.current=false;}
      }
      window.clearTimeout(timer);
      if(live && !document.hidden)timer=window.setTimeout(check,400);
    }
    timer=window.setTimeout(check,400);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{
      live=false;window.clearTimeout(timer);
      window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[tool,stamp,paused,service]);
}
