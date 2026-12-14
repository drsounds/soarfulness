import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { moveHudItem, orderHudIds, setHudHidden } from "./config";
import { EditIcon } from "./ShortcutTray";
import { shortcutsStore, useShortcutsState } from "./store";

// GENVÄGAR: the main view's existing buttons (camera modes, TORNADO, RIDE,
// BADRINGAR, VIND...) in the user's order. Hidden ones are left out, except
// in edit mode, where every button shows with move up/down and hide/show.

export type HudItem = { id: string; node: ReactNode };

export function HudItems({ items }: { items: HudItem[] }) {
  const { t } = useTranslation();
  const { config, editing } = useShortcutsState();
  const ids = items.map((i) => i.id);
  const byId = new Map(items.map((i) => [i.id, i]));
  const order = orderHudIds(ids, config.hudOrder);
  const hidden = new Set(config.hudHidden);
  const leftSide = config.hudSide === "left";

  return (
    <>
      {order.map((id, i) => {
        const item = byId.get(id)!;
        const isHidden = hidden.has(id);
        if (!editing)
          return isHidden ? null : (
            <div key={id} className="contents">
              {item.node}
            </div>
          );
        return (
          <div key={id} className="relative flex items-center">
            <div className={isHidden ? "pointer-events-none opacity-30" : "pointer-events-none"}>
              {item.node}
            </div>
            <div
              className={`absolute top-1/2 flex -translate-y-1/2 gap-0.5 ${
                leftSide ? "left-full" : "right-full"
              }`}
            >
              <EditIcon
                label={t("shortcuts.item.moveEarlier")}
                disabled={i === 0}
                onClick={() => shortcutsStore.setConfig((c) => moveHudItem(c, ids, id, -1))}
              >
                <ChevronUp size={14} />
              </EditIcon>
              <EditIcon
                label={t("shortcuts.item.moveLater")}
                disabled={i === order.length - 1}
                onClick={() => shortcutsStore.setConfig((c) => moveHudItem(c, ids, id, 1))}
              >
                <ChevronDown size={14} />
              </EditIcon>
              <EditIcon
                label={isHidden ? t("shortcuts.item.show") : t("shortcuts.item.hide")}
                onClick={() => shortcutsStore.setConfig((c) => setHudHidden(c, id, !isHidden))}
              >
                {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </EditIcon>
            </div>
          </div>
        );
      })}
    </>
  );
}
