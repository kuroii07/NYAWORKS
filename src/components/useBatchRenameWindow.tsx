import {useState} from "react";
import { openLayerRenameEditor } from "../layerRenameEditor/cepLauncher";
import { BatchRenameEditor } from "../layerRenameEditor/BatchRenameEditor";
import { layerPageCopy } from "../i18n/layerPage";
import { useLanguage } from "../i18n/LanguageProvider";
import { selectionLocale } from "../i18n/selection";

export function useBatchRenameWindow() {
  const [fallback,setFallback]=useState(false);
  const locale=selectionLocale(useLanguage().languageId);
  function open() {
    if (openLayerRenameEditor()==="unavailable") setFallback(true);
  }
  const dialog=fallback && <div className="layer-rename-fallback-shade" role="presentation"
    onMouseDown={event=>{if(event.target===event.currentTarget) setFallback(false);}}>
    <section className="layer-rename-fallback-panel" role="dialog" aria-modal="true" aria-label={layerPageCopy.rename[locale]}>
      <BatchRenameEditor onClose={()=>setFallback(false)}/>
    </section>
  </div>;
  return {open,dialog};
}
