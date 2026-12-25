// Leaves web-only apps out of the native (Capacitor / Android) builds.
//
// An app whose manifest.json says `"webOnly": true` is part of the web site
// only. With EXCLUDE_WEB_ONLY_APPS=1 (set by `build:capacitor`, which the
// Capacitor GitHub Actions run), every import of a file in such an app's
// folder from outside it is answered by an inert stand-in from
// src/native-stubs/<id>/ instead, so none of the app's code ends up in the
// bundle the APK ships. The catalog's glob import of the app's app.ts gets
// a stand-in that exports null, so the registry never sees the app.
//
// Its texts and settings go too: the app's i18n namespace (manifest
// "i18nNamespace") is dropped from src/locales/*.json, and the VOICE
// setting catalog loses the entries for its settings ("settingsPrefix").
//
// An app can also ship on native with only some of its files left out:
// manifest "webOnlyFiles" lists them (file names in the app's folder), and
// every import of one, from inside the app too, gets the stand-in of the
// same name from src/native-stubs/<id>/. "webOnlyI18nKeys" (keys inside the
// app's i18n namespace) and "webOnlySettings" (settings keys, for the VOICE
// catalog) drop the texts and voice entries that belong to those files.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import type { Plugin } from "vite";

type WebOnlyApp = {
  id: string;
  /** The whole app is web only. */
  whole: boolean;
  /** File names (in the app's folder) that are web only, when not the whole app. */
  files: string[];
  i18nNamespace?: string;
  settingsPrefix?: string;
  /** Keys inside i18nNamespace to drop (when not the whole app). */
  i18nKeys: string[];
  /** Settings keys whose VOICE entries to drop (when not the whole app). */
  settings: string[];
};

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export function readWebOnlyApps(rootDir: string): WebOnlyApp[] {
  const appsDir = join(rootDir, "src", "apps");
  const out: WebOnlyApp[] = [];
  for (const id of readdirSync(appsDir)) {
    const file = join(appsDir, id, "manifest.json");
    if (!existsSync(file)) continue;
    const m = JSON.parse(readFileSync(file, "utf8"));
    const whole = m.webOnly === true;
    const files = strings(m.webOnlyFiles);
    if (whole || files.length) {
      out.push({
        id,
        whole,
        files,
        i18nNamespace: m.i18nNamespace,
        settingsPrefix: m.settingsPrefix,
        i18nKeys: strings(m.webOnlyI18nKeys),
        settings: strings(m.webOnlySettings),
      });
    }
  }
  return out;
}

export function excludeWebOnlyAppsEnabled(): boolean {
  return process.env.EXCLUDE_WEB_ONLY_APPS === "1";
}

export function webOnlyApps(rootDir: string = process.cwd()): Plugin {
  const enabled = excludeWebOnlyAppsEnabled();
  const apps = enabled ? readWebOnlyApps(rootDir) : [];
  const appsDir = join(rootDir, "src", "apps");
  const stubsDir = join(rootDir, "src", "native-stubs");
  const ownerOf = (path: string): WebOnlyApp | undefined => {
    const rel = relative(appsDir, path);
    if (rel.startsWith("..")) return undefined;
    const id = rel.split(sep)[0];
    return apps.find((a) => a.id === id);
  };
  return {
    name: "web-only-apps",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!apps.length || !importer || source.startsWith("\0")) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved || resolved.external) return null;
      const path = resolved.id.split("?")[0];
      const app = ownerOf(path);
      if (!app) return null;
      const file = basename(path);
      if (app.whole) {
        // Imports inside the app itself are never reached once its entry
        // points are stubbed.
        if (ownerOf(importer.split("?")[0])?.id === app.id) return null;
      } else if (!app.files.includes(file)) {
        return null;
      }
      const name = file.replace(/\.(tsx?|json)$/, "");
      for (const ext of [".ts", ".tsx"]) {
        const stub = join(stubsDir, app.id, name + ext);
        if (existsSync(stub)) return stub;
      }
      this.error(
        `web-only app "${app.id}": ${relative(rootDir, importer)} imports ${relative(rootDir, path)}, ` +
          `which has no native stand-in in src/native-stubs/${app.id}/`,
      );
    },
    transform(code, id) {
      if (!apps.length) return null;
      const path = id.split("?")[0];
      const rel = relative(rootDir, path).split(sep).join("/");
      // A partly web-only app's manifest: the list of what was left out goes too.
      const m = /^src\/apps\/([^/]+)\/manifest\.json$/.exec(rel);
      if (m && apps.some((a) => a.id === m[1] && !a.whole)) {
        const json = JSON.parse(code);
        delete json.webOnlyFiles;
        delete json.webOnlyI18nKeys;
        delete json.webOnlySettings;
        return { code: JSON.stringify(json), map: null };
      }
      if (dirname(rel) === "src/locales" && rel.endsWith(".json")) {
        const json = JSON.parse(code);
        for (const a of apps) {
          if (!a.i18nNamespace) continue;
          if (a.whole) delete json[a.i18nNamespace];
          else if (json[a.i18nNamespace] && typeof json[a.i18nNamespace] === "object") {
            for (const k of a.i18nKeys) delete json[a.i18nNamespace][k];
          }
        }
        return { code: JSON.stringify(json), map: null };
      }
      if (rel === "src/apps/voice/settingCatalog.generated.ts") {
        const prefixes = apps
          .filter((a) => a.whole)
          .map((a) => a.settingsPrefix)
          .filter((p): p is string => !!p);
        const keys = apps.flatMap((a) => (a.whole ? [] : a.settings));
        if (!prefixes.length && !keys.length) return null;
        const lines = code
          .split("\n")
          .filter(
            (l) =>
              !prefixes.some((p) => l.includes(`key: "${p}`)) &&
              !keys.some((k) => l.includes(`key: "${k}"`)),
          );
        return { code: lines.join("\n"), map: null };
      }
      return null;
    },
  };
}
