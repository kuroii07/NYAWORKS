import React from "react";
import ReactDOM from "react-dom/client";
import { useWindowAppearance } from "../theme/useWindowAppearance";
import { LanguageProvider, useLanguage } from "../i18n/LanguageProvider";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ActionServiceProvider } from "../actions/ActionServiceProvider";
import { ToastProvider } from "../notifications/ToastProvider";
import { BatchRenameEditor } from "./BatchRenameEditor";
import "../styles.css";

function RenameWindow() {
  const { setLanguage } = useLanguage();
  useWindowAppearance(setLanguage);
  return <BatchRenameEditor />;
}

ReactDOM.createRoot(document.getElementById("layer-rename-editor-root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <ActionServiceProvider>
            <RenameWindow />
          </ActionServiceProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  </React.StrictMode>
);
