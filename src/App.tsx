import { useEffect, useState } from "react";
import { PRODUCT_VERSION } from "./about/productInfo";
import { GlobalTooltip } from "./components/GlobalTooltip";
import { ToastProvider } from "./notifications/ToastProvider";
import { AppDialog } from "./components/AppDialog";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { CompositionsPage } from "./pages/CompositionsPage";
import { AnimationPage } from "./pages/AnimationPage";
import { LayersPage } from "./pages/LayersPage";
import { HomePage } from "./pages/HomePage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { SettingsPage } from "./pages/SettingsPage";
import { useSettings } from "./settings/SettingsProvider";
import { useLanguage } from "./i18n/LanguageProvider";
import { useTheme } from "./theme/ThemeProvider";
import { startTextEditorAppearancePublisher } from "./textLayerEditor/appearanceSync";
import {
  resolveStartupPage,
  writeStoredLastPage
} from "./settings/lastPageStorage";
import type { SettingsTabId } from "./settings/types";
import type { PageId } from "./types/navigation";
import { WhatsNewDialog } from "./updates/WhatsNewDialog";
import { useUpdates } from "./updates/UpdatesProvider";
import {
  isCepDevBuild,
  reloadCepHostScript
} from "./dev/cepDevTools";

export default function App() {
  const { copy, languageId } = useLanguage();
  const { themeId, appearance } = useTheme();
  const { generalSettings } = useSettings();
  const {
    isWhatsNewOpen,
    isUpdateOpen,
    availableUpdate,
    closeDialog,
    openUpdatePage
  } = useUpdates();
  const [activePage, setActivePage] = useState<PageId>(() =>
    resolveStartupPage(
      generalSettings.rememberLastPage,
      generalSettings.startupPage,
      typeof window === "undefined" ? undefined : window.localStorage
    )
  );
  const [settingsEntry, setSettingsEntry] = useState<{
    tab: SettingsTabId;
    editHome: boolean;
  }>({
    tab: "general",
    editHome: false
  });

  useEffect(() => {
    if (isCepDevBuild) {
      void reloadCepHostScript();
    }
  }, []);

  useEffect(
    () => startTextEditorAppearancePublisher({
      themeId, languageId, appearance, brightness: generalSettings.interfaceBrightness
    }),
    [languageId, themeId, appearance, generalSettings.interfaceBrightness]
  );

  function handlePageChange(pageId: PageId) {
    setActivePage(pageId);
    writeStoredLastPage(
      pageId,
      typeof window === "undefined" ? undefined : window.localStorage
    );
  }

  function handleResetComplete() {
    setActivePage("home");
  }

  function openSettings(tab: SettingsTabId, editHome = false) {
    setSettingsEntry({ tab, editHome });
    handlePageChange("settings");
  }

  return (
    <ToastProvider>
      <div className="app-shell">
      <TopBar
        isSettingsActive={activePage === "settings"}
        onOpenSettings={() => openSettings("general")}
      />
      <div className="app-body">
        <Sidebar activePage={activePage} onPageChange={handlePageChange} />
        {activePage === "home" ? (
          <HomePage onOpenRename={() => handlePageChange("layers")} onEditLayout={() => openSettings("home", true)} />
        ) : activePage === "settings" ? (
          <SettingsPage
            key={`${settingsEntry.tab}-${settingsEntry.editHome}`}
            onResetComplete={handleResetComplete}
            initialTab={settingsEntry.tab}
            editHomeOnOpen={settingsEntry.editHome}
          />
        ) : activePage === "layers" ? (
          <LayersPage />
        ) : activePage === "compositions" ? (
          <CompositionsPage />
        ) : activePage === "animation" ? (
          <AnimationPage />
        ) : activePage === "resources" ? (
          <ResourcesPage />
        ) : (
          <PlaceholderPage pageId={activePage} />
        )}
      </div>
      <GlobalTooltip />
      {isWhatsNewOpen ? <WhatsNewDialog onClose={closeDialog} /> : null}
      {isUpdateOpen && availableUpdate ? (
        <AppDialog
          title={copy.updateDialog.title}
          description={`${copy.updateDialog.currentVersion} ${PRODUCT_VERSION} · ${copy.updateDialog.availableVersion} ${availableUpdate.tagName}`}
          primaryAction={{
            label: copy.updateDialog.update,
            onClick: openUpdatePage
          }}
          secondaryAction={{
            label: copy.updateDialog.notNow,
            onClick: closeDialog
          }}
          onClose={closeDialog}
        >
          <div className="update-dialog-summary">
            <strong>{availableUpdate.title}</strong>
            <p>
              {availableUpdate.body.trim() || copy.updateDialog.summaryFallback}
            </p>
          </div>
        </AppDialog>
      ) : null}
      </div>
    </ToastProvider>
  );
}
