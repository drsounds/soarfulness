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
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import type { Plugin } from "vite";

type WebOnlyApp = { id: string; i18nNamespace?: string; settingsPrefix?: string };

export function readWebOnlyApps(rootDir: string): WebOnlyApp[] {
  const appsDir = join(rootDir, "src", "apps");
  const out: WebOnlyApp[] = [];
  for (const id of readdirSync(appsDir)) {
    const file = join(appsDir, id, "manifest.json");
    if (!existsSync(file)) continue;
    const m = JSON.parse(readFileSync(file, "utf8"));
    if (m.webOnly === true) {
      out.push({ id, i18nNamespace: m.i18nNamespace, settingsPrefix: m.settingsPrefix });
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
      // Imports inside the app itself are never reached once its entry
      // points are stubbed.
      if (ownerOf(importer.split("?")[0])?.id === app.id) return null;
      const name = basename(path).replace(/\.(tsx?|json)$/, "");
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
      if (dirname(rel) === "src/locales" && rel.endsWith(".json")) {
        const json = JSON.parse(code);
        for (const a of apps) if (a.i18nNamespace) delete json[a.i18nNamespace];
        return { code: JSON.stringify(json), map: null };
      }
      if (rel === "src/apps/voice/settingCatalog.generated.ts") {
        const prefixes = apps.map((a) => a.settingsPrefix).filter((p): p is string => !!p);
        if (!prefixes.length) return null;
        const lines = code
          .split("\n")
          .filter((l) => !prefixes.some((p) => l.includes(`key: "${p}`)));
        return { code: lines.join("\n"), map: null };
      }
      return null;
    },
  };
}
