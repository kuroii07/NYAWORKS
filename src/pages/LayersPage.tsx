import { LayerToolGrid, useLayerTools } from "../components/LayerTools";
import { useCallback, useEffect, useState } from "react";
import { ArrowClockwise, SelectionAll, TextAa } from "@phosphor-icons/react";
import { useActionService } from "../actions/ActionServiceProvider";
import { getLayerFailureMessage } from "../actions/layerFeedback";
import { useLanguage } from "../i18n/LanguageProvider";
import { useToast } from "../notifications/ToastProvider";
import { SelectionPanel, useSelectionTools } from "../components/SelectionTools";
import { LockedLayersPanel } from "../components/LockedLayersPanel";
import { CreateToolGrid, SpatialGrid, useLayerQuickActions } from "../components/LayerQuickTools";
import { selectionIcons } from "../icons/selectionIcons";
import { LayerSections } from "../components/LayerSections";
import { useBatchRenameWindow } from "../components/useBatchRenameWindow";
import { layerToolCopy } from "../i18n/layerTools";
import { layerPageCopy } from "../i18n/layerPage";
import { selectionLocale } from "../i18n/selection";
import "./layersPage.css";

export function LayersPage() {
  const { copy, languageId } = useLanguage();
  const pageLocale = selectionLocale(languageId);
  const service = useActionService();
  const { toast } = useToast();
  const actions = useLayerQuickActions();
  const [context, setContext] = useState<{ compName: string; selected: number } | null>(null);
  const [pending, setPending] = useState(false);
  const refresh = useCallback(async () => {
    setPending(true);
    const result = await service.run("layer.rename.batch");
    setPending(false);
    if (result.success && result.data && typeof result.data === "object" && "compName" in result.data && "rows" in result.data) {
      const data = result.data as { compName: string; rows: { selected: boolean }[] };
      setContext({ compName: data.compName, selected: data.rows.filter((row) => row.selected).length });
    } else {
      setContext(null);
      toast.warning(getLayerFailureMessage(result.error, copy.home.layerFeedback));
    }
  }, [copy, service, toast]);
  const selection = useSelectionTools(refresh);
  const tools = useLayerTools(refresh);
  useEffect(() => { void refresh(); }, [refresh]);
  const rename=useBatchRenameWindow();
  return <main className="layers-page">
    {selection.lockList && <LockedLayersPanel list={selection.lockList} tools={selection}/>} 
    {selection.view && <SelectionPanel key={selection.view} view={selection.view} tools={selection}/>} 
    <header className="layers-heading">
      <h1>{copy.navigation.layers}</h1>
      {context && <span title={context.compName}>{context.compName}</span>}
      {context && <b>{layerPageCopy.selected[pageLocale].replace("{n}", String(context.selected))}</b>}
      <button type="button" title={layerPageCopy.refresh[pageLocale]} aria-label={layerPageCopy.refresh[pageLocale]} onClick={refresh} disabled={pending}><ArrowClockwise aria-hidden="true" /></button>
    </header>
    {rename.dialog}
    {tools.dialog}
    <LayerSections onMirror={()=>tools.run("mirrorLayers",{mirror:"settings"})} onConnection={()=>tools.run("connectLayers",{connection:"settings"})} onMarker={marker=>tools.run("addMarker",{marker})} sections={{
      manage:{title:layerPageCopy.manage[pageLocale],content:
        <LayerToolGrid group="sources" tools={tools}>
          <button type="button" data-home-tool="layerRename" className="layer-tile" onClick={rename.open} title={layerPageCopy.rename[pageLocale]}><TextAa aria-hidden="true" /><span>{layerPageCopy.rename[pageLocale]}</span></button>
          <button type="button" data-home-tool="advancedSelection" className="layer-tile" onClick={() => selection.open("advanced")} title={selection.t("advanced")}><SelectionAll aria-hidden="true" /><span>{selection.t("advanced")}</span></button>
          {(["locked", "lockSelected", "invert", "clear"] as const).map((key) => {
            const Icon = selectionIcons[key];
            return <button type="button" key={key} data-home-tool={key==="invert"?"invertSelection":key}
              className="layer-tile" disabled={selection.pending} onClick={() => selection.run(key)}
              title={selection.label(key)}><Icon aria-hidden="true" /><span>{selection.label(key)}</span></button>;
          })}
        </LayerToolGrid>},
      display:{title:layerToolCopy.display[pageLocale],content:<LayerToolGrid group="display" tools={tools}/>},
      order:{title:layerToolCopy.order[pageLocale],content:<LayerToolGrid group="order" tools={tools}/>},
      time:{title:layerToolCopy.time[pageLocale],content:<LayerToolGrid group="time" tools={tools}/>},
      transform:{title:layerToolCopy.transform[pageLocale],content:<LayerToolGrid group="transform" tools={tools}/>},
      arrangement:{title:layerToolCopy.arrangement[pageLocale],content:<LayerToolGrid group="arrangement" tools={tools}/>},
      properties:{title:layerToolCopy.properties[pageLocale],content:<LayerToolGrid group="properties" tools={tools}/>},
      create:{title:copy.home.createPanelTitle,content:
        <CreateToolGrid labeled selection={selection} copy={copy.home} mode="create"
          onLayerAction={async (action, modifier) => { await actions.handleLayerAction(action, modifier); await refresh(); }} />},
      spatial:{title:copy.home.spacePanelTitle,content:
        <div className="layer-spatial">
          {(["anchor","align"] as const).map(mode=><div key={mode}>
            <h3>{mode==="anchor"?copy.home.anchorLabel:copy.home.alignLabel}</h3>
            <SpatialGrid copy={copy.home} mode={mode} onAnchorPosition={actions.handleAnchorPosition} onAlignment={actions.handleAlignment}/>
          </div>)}
        </div>}
    }}/>
  </main>;
}
