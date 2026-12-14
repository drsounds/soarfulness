import type { i18n as I18n } from "i18next";
import { useTranslation } from "react-i18next";
import { addShortcut, findShortcut, removeShortcut, type ShortcutRow } from "./config";
import { shortcutsStore, type MenuItem } from "./store";
import { normalizeLabel } from "./targets";
import { useLongPress } from "./useLongPress";

// GENVÄGAR: the long-press menu of a settings row: "add to main view" (or
// "remove" when it's already there) and edit mode. Main view elements have
// their own (Movable.tsx).

/** The i18n key whose text (in the current language) is `label`, if any. */
export function findLabelKey(i18n: I18n, label: string): string | undefined {
  const bundle = i18n.getResourceBundle?.(i18n.language, "translation") as unknown;
  const want = normalizeLabel(label);
  let found: string | undefined;
  const walk = (node: unknown, path: string) => {
    if (found) return;
    if (typeof node === "string") {
      if (normalizeLabel(node) === want) found = path;
    } else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(bundle, "");
  return found;
}

/** Long-press handlers for a settings row (components/SettingRow.tsx). */
export function useSettingRowShortcut(label: string, group: string | null) {
  const { t, i18n } = useTranslation();
  return useLongPress(({ x, y }) => {
    const store = shortcutsStore;
    const keys = store.resolver?.keysForLabel(label, group) ?? [];
    // The row itself is the shortcut whenever it sits in a settings group;
    // the key (when the catalog knows it) adds the mode rules.
    const key = keys.length === 1 ? keys[0] : undefined;
    const row: ShortcutRow | undefined = group
      ? { group, label, labelKey: findLabelKey(i18n, label) }
      : undefined;
    if (!row?.labelKey && row) delete row.labelKey;
    const items: MenuItem[] = [];
    if (row || key) {
      const existing = findShortcut(store.get().config, { row, key });
      items.push(
        existing
          ? {
              label: t("shortcuts.menu.remove"),
              danger: true,
              onSelect: () => {
                store.setConfig((c) => removeShortcut(c, existing.id));
                store.showToast(t("shortcuts.toast.removed"));
              },
            }
          : {
              label: t("shortcuts.menu.add"),
              onSelect: () => {
                store.setConfig((c) => addShortcut(c, { row, key }));
                store.showToast(t("shortcuts.toast.added"));
              },
            },
      );
    } else {
      items.push({ label: t("shortcuts.menu.unavailable"), onSelect: () => {} });
    }
    items.push({ label: t("shortcuts.menu.edit"), onSelect: () => store.setEditing(true) });
    store.openMenu({ x, y, title: label, items });
  });
}
