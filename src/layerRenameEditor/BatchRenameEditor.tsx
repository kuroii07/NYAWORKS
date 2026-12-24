import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, CheckCircle, TextAa, WarningCircle, X } from "@phosphor-icons/react";
import { useActionService } from "../actions/ActionServiceProvider";
import { RENAME_ID } from "../actions/definitions/renameAction";
import { getLayerFailureMessage } from "../actions/layerFeedback";
import { initialRules, isRenameSnapshot, previewNames, type RenameSnapshot } from "../layers/rename";
import { useLanguage } from "../i18n/LanguageProvider";
import { layerPageCopy } from "../i18n/layerPage";
import { selectionCopy, selectionLocale } from "../i18n/selection";
import { useToast } from "../notifications/ToastProvider";
import "./styles.css";

export function BatchRenameEditor({ onClose }: { onClose?: () => void }) {
  const { copy, languageId } = useLanguage();
  const locale = selectionLocale(languageId);
  const t = (key: keyof typeof layerPageCopy) => layerPageCopy[key][locale];
  const service = useActionService();
  const { toast } = useToast();
  const [snapshot, setSnapshot] = useState<RenameSnapshot | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [rules, setRules] = useState(initialRules);
  const [allowDuplicates, setAllowDuplicates] = useState(false);
  const writing = useRef(false);

  const refresh = useCallback(async () => {
    if (writing.current) return;
    setPending(true);
    const result = await service.run(RENAME_ID);
    setPending(false);
    if (result.success && isRenameSnapshot(result.data)) {
      setSnapshot(result.data);
      setStatus("");
    } else {
      setSnapshot(null);
      setStatus(getLayerFailureMessage(result.error, copy.home.layerFeedback));
    }
  }, [copy, service]);

  useEffect(() => { void refresh(); }, [refresh]);

  const { preview, changed, invalid, duplicates } = previewNames(snapshot?.rows ?? [], rules);
  const ready = !!snapshot && !pending && !invalid && changed > 0 && (!duplicates || allowDuplicates);

  async function apply() {
    if (!ready || !snapshot || writing.current) return;
    writing.current = true;
    setPending(true);
    const result = await service.run(RENAME_ID, {
      rename: { token: snapshot.token, names: preview.map((row) => row.next) }
    });
    writing.current = false;
    if (result.success) {
      toast.info(t("success").replace("{n}", String(changed)));
      setRules(initialRules);
      await refresh();
    } else {
      setPending(false);
      setSnapshot(null);
      const code = result.error?.code;
      const message = code === "rename-rollback-failed" ? t("partial")
        : code === "stale-rename" || code === "action-unavailable" ? t("stale") : t("failed");
      setStatus(message);
      toast.error(message);
    }
  }

  function field(key: "base" | "prefix" | "suffix" | "find" | "replace" | "start" | "step" | "digits") {
    const numeric = ["start", "step", "digits"].includes(key);
    return <label>{t(key)}
      <input type="text" inputMode={numeric ? "numeric" : "text"} value={rules[key]}
        placeholder={key === "base" ? t("keep") : undefined}
        onChange={(event) => { setRules({ ...rules, [key]: event.target.value }); setAllowDuplicates(false); }} />
    </label>;
  }

  return <div className="rename-editor">
    <header className="rename-editor__header">
      <TextAa aria-hidden="true" />
      <h1>{t("rename")}</h1>
      <div className="rename-editor__actions">
        <button type="button" title={t("refresh")} aria-label={t("refresh")} onClick={refresh} disabled={pending}>
          <ArrowClockwise aria-hidden="true" />
        </button>
        {onClose && <button type="button" title={selectionCopy.close[locale]} aria-label={selectionCopy.close[locale]} onClick={onClose}>
          <X aria-hidden="true" />
        </button>}
      </div>
    </header>
    <div className="rename-editor__body">
      {snapshot && <div className="rename-editor__context">
        <span title={snapshot.compName}>{snapshot.compName}</span>
        <span>{t("selected").replace("{n}", String(preview.length))}</span>
      </div>}
      <section className="rename-editor__form" aria-label={t("rename")}>
        {field("base")}
        <div>{field("find")}{field("replace")}</div>
        <div>{field("prefix")}{field("suffix")}</div>
        <div className="rename-editor__checks">
          <label><input type="checkbox" checked={rules.number} onChange={(event) => { setRules({ ...rules, number: event.target.checked }); setAllowDuplicates(false); }} />{t("number")}</label>
          {rules.number && <label><input type="checkbox" checked={rules.reverse} onChange={(event) => { setRules({ ...rules, reverse: event.target.checked }); setAllowDuplicates(false); }} />{t("reverse")}</label>}
        </div>
        {rules.number && <div>{field("start")}{field("step")}{field("digits")}</div>}
      </section>
      <section className="rename-editor__preview">
        <h2>{t("preview")}</h2>
        {status ? <p className="rename-editor__warning" role="status"><WarningCircle aria-hidden="true" />{status}</p>
        : preview.length ? <ol>{preview.map((row) => <li key={row.id} data-issue={row.invalid || row.duplicate || undefined}>
          <small>{row.index}</small><span title={row.name}>{row.name}</span><span aria-hidden="true">→</span><strong title={row.next}>{row.next || "∅"}</strong>
        </li>)}</ol> : <p>{t("empty")}</p>}
        {invalid && <p className="rename-editor__warning" role="alert">{t("invalid")}</p>}
        {duplicates && <label className="rename-editor__allow"><input type="checkbox" checked={allowDuplicates} onChange={(event) => setAllowDuplicates(event.target.checked)} />{t("duplicate")}</label>}
      </section>
    </div>
    <footer className="rename-editor__footer">
      {changed > 0 && <p className="rename-editor__note">{t("note")}</p>}
      <button className="rename-editor__apply" type="button" disabled={!ready} onClick={apply}>
        {ready ? <CheckCircle aria-hidden="true" /> : null}{t("apply").replace("{n}", String(changed))}
      </button>
    </footer>
  </div>;
}
