import { useState } from "react";
import { AppDialog } from "../components/AppDialog";
import { useLanguage } from "../i18n/LanguageProvider";
import { currentRelease, previousReleases } from "./releaseNotes";
import type { BundledRelease } from "./types";

const RECENT_LIMIT = 3;

function HistoryEntry({ release }: { release: BundledRelease }) {
  return (
    <details>
      <summary>{release.version} · {release.releaseDate}</summary>
      <ReleaseSections release={release} />
    </details>
  );
}

function ReleaseSections({ release }: { release: BundledRelease }) {
  const { languageId, copy } = useLanguage();
  const notes = release.notes[languageId];

  return (
    <div className="whats-new-dialog">
      {(["features", "improvements", "fixes"] as const).map((id) =>
        notes[id].length ? (
          <section key={id}>
            <h3>{copy.whatsNew[id]}</h3>
            <ul>
              {notes[id].map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ) : null
      )}
    </div>
  );
}

export function WhatsNewDialog({ onClose }: { onClose: () => void }) {
  const { copy: { whatsNew: labels } } = useLanguage();
  const [showOlder, setShowOlder] = useState(false);
  const olderCount = previousReleases.length - RECENT_LIMIT;
  return (
    <AppDialog
      className="release-dialog"
      title={labels.title}
      description={`${labels.version} ${currentRelease.version} · ${labels.releaseDate} ${currentRelease.releaseDate}`}
      primaryAction={{ label: labels.close, onClick: onClose }}
      onClose={onClose}
    >
      <ReleaseSections release={currentRelease} />
      {previousReleases.length > 0 && (
        <div className="release-history">
          <h3>{labels.history}</h3>
          {previousReleases.slice(0, RECENT_LIMIT).map((release) => (
            <HistoryEntry key={release.version} release={release} />
          ))}
          {olderCount > 0 && (
            <button
              type="button"
              className="release-history__toggle"
              aria-expanded={showOlder}
              onClick={() => setShowOlder((open) => !open)}
            >
              {showOlder ? labels.hideOlder : labels.showOlder} ({olderCount})
            </button>
          )}
          {showOlder && previousReleases.slice(RECENT_LIMIT).map((release) => (
            <HistoryEntry key={release.version} release={release} />
          ))}
        </div>
      )}
    </AppDialog>
  );
}
