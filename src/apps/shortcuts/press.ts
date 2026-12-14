import { useTranslation } from "react-i18next";
import { addShortcut, removeShortcutByKey, setHudHidden } from "./config";
import { shortcutsStore, type MenuItem } from "./store";
import { useLongPress } from "./useLongPress";

// GENVÄGAR: the long-press menus. A settings row offers "add to main view"
// (or "remove" when it's already there); a main view button offers "hide"
// and edit mode.

/** Long-press handlers for a settings row (components/SettingRow.tsx). */
export function useSettingRowShortcut(label: string, group: string | null) {
  const { t } = useTranslation();
  return useLongPress(({ x, y }) => {
    const store = shortcutsStore;
    const resolver = store.resolver;
    const keys = resolver?.keysForLabel(label, group) ?? [];
    const items: MenuItem[] = [];
    const config = store.get().config;
    for (const key of keys) {
      const target = resolver?.target(key);
      if (!target) continue;
      const suffix = keys.length > 1 ? ` · ${key}` : "";
      if (config.shortcuts.some((s) => s.key === key)) {
        items.push({
          label: t("shortcuts.menu.remove") + suffix,
          danger: true,
          onSelect: () => {
            store.setConfig((c) => removeShortcutByKey(c, key));
            store.showToast(t("shortcuts.toast.removed"));
          },
        });
      } else {
        items.push({
          label: t("shortcuts.menu.add") + suffix,
          onSelect: () => {
            store.setConfig((c) => addShortcut(c, key));
            store.showToast(t("shortcuts.toast.added"));
          },
        });
      }
    }
    if (!items.length) {
      items.push({ label: t("shortcuts.menu.unavailable"), onSelect: () => {} });
    }
    items.push({ label: t("shortcuts.menu.edit"), onSelect: () => store.setEditing(true) });
    store.openMenu({ x, y, title: label, items });
  });
}

/** Long-press handlers for a main view HUD button (hide it, or edit the layout). */
export function useHudItemShortcut(id: string | undefined, label: string) {
  const { t } = useTranslation();
  return useLongPress(
    id
      ? ({ x, y }) =>
          shortcutsStore.openMenu({
            x,
            y,
            title: label,
            items: [
              {
                label: t("shortcuts.menu.hide"),
                danger: true,
                onSelect: () => {
                  shortcutsStore.setConfig((c) => setHudHidden(c, id, true));
                  shortcutsStore.showToast(t("shortcuts.toast.hidden"));
                },
              },
              { label: t("shortcuts.menu.edit"), onSelect: () => shortcutsStore.setEditing(true) },
            ],
          })
      : null,
  );
}
