import type { ShortcutResolver } from "./store";
import { buildLabelIndex, resolveRowKeys, type LabelledRow, type ShortcutTarget } from "./targets";

/**
 * The host's resolver: every setting a shortcut can be made for (targets),
 * the settings rows by label (rows: settings key + i18n label key), and the
 * settings group each key's app lives in (to tell rows with the same label
 * apart).
 */
export function createShortcutResolver(input: {
  targets: readonly ShortcutTarget[];
  rows: readonly LabelledRow[];
  translate: (i18nKey: string) => string;
  groupOf: (key: string) => string | undefined;
}): ShortcutResolver {
  const byKey = new Map(input.targets.map((tg) => [tg.key, tg]));
  const index = buildLabelIndex(input.rows, input.translate);
  return {
    keysForLabel: (label, group) =>
      resolveRowKeys(index, label, group, input.groupOf).filter((k) => byKey.has(k)),
    target: (key) => byKey.get(key),
  };
}
