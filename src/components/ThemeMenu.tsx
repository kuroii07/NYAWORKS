import { useEffect, useId, useRef, useState } from "react";
import { Check, CirclesThree } from "@phosphor-icons/react";
import { useLanguage } from "../i18n/LanguageProvider";
import { useTheme } from "../theme/ThemeProvider";
import { getNextThemeId, themesFor } from "../theme/themes";

export function ThemeMenu() {
  const { copy } = useLanguage();
  const { themeId, setTheme, appearance } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="theme-menu" ref={containerRef}>
      <button
        className="icon-button"
        type="button"
        aria-label={copy.topbar.themeAria}
        aria-expanded={isOpen}
        aria-controls={menuId}
        title={copy.topbar.themeTitle}
        onClick={() => {
          setTheme(getNextThemeId(themeId));
          setIsOpen(false);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          setIsOpen((open) => !open);
        }}
      >
        <CirclesThree aria-hidden="true" weight="regular" />
      </button>

      {isOpen ? (
        <div className="theme-popover" id={menuId} role="menu">
          <div className="theme-popover__header">
            <span>{copy.topbar.themeHeading}</span>
            <span>{copy.settings.general.appearanceOptions[appearance]}</span>
          </div>

          <div className="theme-options">
            {themesFor(appearance).map((theme) => {
              const isSelected = theme.id === themeId;

              return (
                <button
                  className="theme-option"
                  data-selected={isSelected}
                  key={theme.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setTheme(theme.id);
                    setIsOpen(false);
                  }}
                >
                  <span className="theme-option__swatches" aria-hidden="true">
                    {theme.swatches.map((color) => (
                      <span key={color} style={{ backgroundColor: color }} />
                    ))}
                  </span>

                  <span className="theme-option__copy">
                    <strong>{theme.name}</strong>
                    <small>{theme.englishName}</small>
                  </span>

                  <span className="theme-option__check" aria-hidden="true">
                    {isSelected ? <Check weight="bold" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
