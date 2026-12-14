import { downloadJsonFile, pickJsonFile, readJsonFile } from "@/lib/presets";
import { fromShortcutsFile, shortcutsFileName, toShortcutsFile } from "./config";
import { shortcutsStore } from "./store";

// GENVÄGAR: export / import of the main view layout as a JSON file, through
// the same device-file helpers as the settings presets (lib/deviceFiles.ts
// handles the Android WebView, which ignores <a download>).

export async function exportShortcuts(messages: { done: string }): Promise<void> {
  const ok = await downloadJsonFile(
    shortcutsFileName(),
    toShortcutsFile(shortcutsStore.get().config),
  );
  if (ok) shortcutsStore.showToast(messages.done);
}

export function importShortcuts(messages: { done: string; failed: string }): void {
  pickJsonFile(async (file) => {
    try {
      const config = fromShortcutsFile(await readJsonFile(file));
      if (!config) throw new Error("not a shortcuts file");
      shortcutsStore.setConfig(config);
      shortcutsStore.showToast(messages.done);
    } catch {
      shortcutsStore.showToast(messages.failed);
    }
  });
}
