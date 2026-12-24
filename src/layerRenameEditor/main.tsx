import React from "react";
import ReactDOM from "react-dom/client";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { ThemeProvider } from "../theme/ThemeProvider";
import { ActionServiceProvider } from "../actions/ActionServiceProvider";
import { ToastProvider } from "../notifications/ToastProvider";
import { BatchRenameEditor } from "./BatchRenameEditor";
import "../styles.css";

ReactDOM.createRoot(document.getElementById("layer-rename-editor-root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <ActionServiceProvider>
            <BatchRenameEditor />
          </ActionServiceProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  </React.StrictMode>
);
