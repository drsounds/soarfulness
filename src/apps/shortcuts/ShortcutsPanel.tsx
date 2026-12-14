import { useTranslation } from "react-i18next";
import { Download, Pencil, Upload, X } from "lucide-react";
import { removeShortcut } from "./config";
import { exportShortcuts, importShortcuts } from "./io";
import { shortcutsStore, useShortcutsState } from "./store";

// GENVÄGAR in settings: what's on the main view, edit mode, export/import.

export function ShortcutsPanel() {
  const { t } = useTranslation();
  const { config } = useShortcutsState();
  const resolver = shortcutsStore.resolver;
  const hiddenCount = Object.values(config.elements).filter((e) => e.hidden).length;
  const btn =
    "ui-line-2 ui-ink ui-press flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-medium tracking-[0.15em] transition active:scale-[0.99]";
  return (
    <div className="flex flex-col gap-3 py-2">
      <p className="ui-ink-muted text-xs leading-relaxed">{t("shortcuts.panel.desc")}</p>
      <button type="button" className={btn} onClick={() => shortcutsStore.setEditing(true)}>
        <Pencil size={14} /> {t("shortcuts.panel.edit")}
      </button>
      {config.shortcuts.length === 0 ? (
        <p className="ui-ink-muted ui-line-2 rounded-2xl border border-dashed px-4 py-3 text-xs leading-relaxed">
          {t("shortcuts.panel.empty")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {config.shortcuts.map((s) => (
            <li
              key={s.id}
              className="ui-line-1 flex items-center justify-between gap-3 border-b px-1 py-2.5"
            >
              <span className="ui-ink text-sm">
                {s.label ??
                  (s.row ? (s.row.labelKey ? t(s.row.labelKey) : s.row.label) : undefined) ??
                  (s.key ? resolver?.target(s.key)?.label : undefined) ??
                  s.key}
              </span>
              <button
                type="button"
                aria-label={t("shortcuts.item.remove")}
                title={t("shortcuts.item.remove")}
                onClick={() => shortcutsStore.setConfig((c) => removeShortcut(c, s.id))}
                className="ui-ink-muted ui-press flex h-8 w-8 items-center justify-center rounded-full"
              >
                <X size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {hiddenCount > 0 && (
        <button
          type="button"
          className={btn}
          onClick={() =>
            shortcutsStore.setConfig((c) => ({
              ...c,
              elements: Object.fromEntries(
                Object.entries(c.elements).map(([id, e]) => [id, { ...e, hidden: undefined }]),
              ),
            }))
          }
        >
          {t("shortcuts.panel.showAll", { count: hiddenCount })}
        </button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => void exportShortcuts({ done: t("shortcuts.toast.exported") })}
        >
          <Download size={14} /> {t("shortcuts.edit.export")}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() =>
            importShortcuts({
              done: t("shortcuts.toast.imported"),
              failed: t("shortcuts.toast.importFailed"),
            })
          }
        >
          <Upload size={14} /> {t("shortcuts.edit.import")}
        </button>
      </div>
    </div>
  );
}
