import { cleanupText } from "../i18n/cleanup";
import { LayerSections } from "../components/LayerSections";
import { LayerToolGrid, useLayerTools } from "../components/LayerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText,sectionText } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import "./layersPage.css";

export function AnimationPage() {
  const {copy,languageId}=useLanguage();
  const locale=selectionLocale(languageId);
  const tools=useLayerTools();
  return <main className="layers-page animation-page" aria-label={copy.navigation.animation}>
    <LayerSections animation heading={<h1>{copy.navigation.animation}</h1>} sections={{
      keyframes:{title:keyframeText.title[locale],content:<LayerToolGrid group="keyframes" tools={tools}/>},
      curves:{title:keyframeText.curves[locale],content:<LayerToolGrid group="curves" tools={tools}/>},
      motion:{title:sectionText.motion[locale],content:<LayerToolGrid group="motion" tools={tools}/>},
      loops:{title:sectionText.loops[locale],content:<LayerToolGrid group="loops" tools={tools}/>},
      graphics:{title:sectionText.graphics[locale],content:<LayerToolGrid group="graphics" tools={tools}/>},
      cleanup:{title:sectionText.cleanup[locale],content:<><div className="cleanup-shortcut">{cleanupText.shortcut[locale]}</div><LayerToolGrid group="cleanup" tools={tools}/></>},
      expressions:{title:sectionText.expressions[locale],content:<LayerToolGrid group="expressions" tools={tools}/>}
    }}/>
    {tools.dialog}
  </main>;
}
