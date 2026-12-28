import { LayerSections } from "../components/LayerSections";
import { LayerToolGrid, useLayerTools } from "../components/LayerTools";
import { useLanguage } from "../i18n/LanguageProvider";
import { keyframeText } from "../i18n/layerTools";
import { selectionLocale } from "../i18n/selection";
import "./layersPage.css";

export function AnimationPage() {
  const {copy,languageId}=useLanguage();
  const locale=selectionLocale(languageId);
  const tools=useLayerTools();
  return <main className="layers-page animation-page" aria-label={copy.navigation.animation}>
    <LayerSections animation sections={{
      keyframes:{title:keyframeText.title[locale],content:<LayerToolGrid group="keyframes" tools={tools}/>},
      curves:{title:keyframeText.curves[locale],content:<LayerToolGrid group="curves" tools={tools}/>}
    }}/>
    {tools.dialog}
  </main>;
}
