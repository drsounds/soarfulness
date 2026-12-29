#!/usr/bin/env node
// Regenerates the app's third-party attribution from what is actually
// installed (bun.lock → node_modules), plus the hand-kept credits for code,
// fonts, models and sounds that don't come from npm (src/third-party/).
//
// Writes:
//   src/generated/third-party-licenses.json — name/version/license per
//     shipped npm package, shown as a table on /licenses.
//   public/third-party-licenses.txt — the full notices: every credit and
//     package with its copyright line and complete license text (and NOTICE
//     file where the package has one), linked from /licenses. MIT, BSD,
//     Apache-2.0 and OFL all require that text to travel with the app.
//
// Starts from package.json "dependencies" (not devDependencies) and follows
// dependencies/optionalDependencies/peerDependencies through node_modules
// with Node's lookup rules, so only packages that can reach the app are
// listed. A few dependencies are build-time only (Vite plugins, types); they
// are skipped as roots. Run `bun install` first, then:
//   bun run licenses:generate
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const thirdPartyDir = join(rootDir, "src/third-party");

// Dependencies that run only inside the build (Vite plugins, type packages)
// and leave nothing of their own in the shipped app.
const BUILD_ONLY_ROOTS = new Set([
  "@tailwindcss/vite",
  "@tanstack/router-plugin",
  "@types/three",
  "vite-tsconfig-paths",
]);

const rootPkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"));
if (!existsSync(join(rootDir, "node_modules"))) {
  console.error("node_modules is missing: run `bun install` first.");
  process.exit(1);
}

function resolvePackageDir(name, fromDir) {
  let dir = fromDir;
  for (;;) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function licenseOf(pkg) {
  if (typeof pkg.license === "string") return pkg.license;
  if (pkg.license && typeof pkg.license.type === "string") return pkg.license.type;
  if (Array.isArray(pkg.licenses)) {
    const ids = pkg.licenses.map((l) => (typeof l === "string" ? l : l?.type)).filter(Boolean);
    if (ids.length) return ids.length > 1 ? `(${ids.join(" OR ")})` : ids[0];
  }
  return "UNKNOWN";
}

function authorOf(pkg) {
  const a = pkg.author;
  if (!a) return "";
  return typeof a === "string" ? a : (a.name ?? "");
}

function repoUrl(pkg) {
  const r = pkg.repository;
  const url = typeof r === "string" ? r : r?.url;
  if (!url) return pkg.homepage ?? "";
  return url
    .replace(/^git\+/, "")
    .replace(/^git:\/\//, "https://")
    .replace(/\.git$/, "")
    .replace(/^github:/, "https://github.com/")
    .replace(/^([\w-]+\/[\w.-]+)$/, "https://github.com/$1");
}

function readFiles(dir, re) {
  return readdirSync(dir)
    .filter((f) => re.test(f) && statSync(join(dir, f)).isFile())
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8").trim());
}

const LICENSE_FILE = /^(licen[cs]e|copying)(\b|[-_.].*)?$/i;
const NOTICE_FILE = /^notice(\.(md|txt))?$/i;
const standardText = {
  "Apache-2.0": readFileSync(join(thirdPartyDir, "licenses/Apache-2.0.txt"), "utf8").trim(),
};

const MIT_BODY = readFileSync(join(thirdPartyDir, "licenses/fft-ocean-MIT.txt"), "utf8")
  .split(/\n\n/)
  .slice(2)
  .join("\n\n")
  .trim();

const seen = new Map(); // package dir → info (null when skipped)
const queue = Object.keys(rootPkg.dependencies ?? {})
  .filter((n) => !BUILD_ONLY_ROOTS.has(n))
  .map((name) => ({ name, from: rootDir }));

while (queue.length) {
  const { name, from } = queue.shift();
  const dir = resolvePackageDir(name, from);
  if (!dir || seen.has(dir)) continue;
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  // Platform-specific native binaries (esbuild, rolldown, lightningcss…) are
  // build tools that differ per machine; skipping them keeps the output the
  // same wherever it is generated.
  if (pkg.os || pkg.cpu) {
    seen.set(dir, null);
    continue;
  }
  const license = licenseOf(pkg);
  let texts = readFiles(dir, LICENSE_FILE);
  let note = "";
  if (!texts.length) {
    // No license file: fall back to the standard text of each license the
    // package names (e.g. "MIT", "Apache-2.0 AND MIT").
    const holder = authorOf(pkg) || `the ${pkg.name ?? name} authors`;
    if (/\bMIT\b/.test(license))
      texts.push(`MIT License\n\nCopyright (c) ${holder}\n\n${MIT_BODY}`);
    if (/Apache-2\.0/.test(license)) texts.push(standardText["Apache-2.0"]);
    if (texts.length)
      note = "(The package ships no license file; the standard license text follows.)";
  }
  seen.set(dir, {
    name: pkg.name ?? name,
    version: pkg.version ?? "",
    license,
    author: authorOf(pkg),
    url: repoUrl(pkg),
    texts,
    notices: readFiles(dir, NOTICE_FILE),
    note,
  });
  const deps = {
    ...pkg.dependencies,
    ...pkg.optionalDependencies,
    ...pkg.peerDependencies,
  };
  for (const dep of Object.keys(deps)) queue.push({ name: dep, from: dir });
}

// One entry per name: the newest installed version.
function compareVersions(a, b) {
  const pa = a.split(/[.-]/).map((n) => (Number.isNaN(Number(n)) ? n : Number(n)));
  const pb = b.split(/[.-]/).map((n) => (Number.isNaN(Number(n)) ? n : Number(n)));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x - y;
    return String(x) > String(y) ? 1 : -1;
  }
  return 0;
}
const byName = new Map();
for (const info of seen.values()) {
  if (!info) continue;
  const existing = byName.get(info.name);
  if (!existing || compareVersions(info.version, existing.version) > 0) byName.set(info.name, info);
}
const packages = [...byName.values()].sort((a, b) =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
);

writeFileSync(
  join(rootDir, "src/generated/third-party-licenses.json"),
  JSON.stringify(
    packages.map(({ name, version, license }) => ({ name, version, license })),
    null,
    2,
  ) + "\n",
);

// Full notices file.
const credits = JSON.parse(readFileSync(join(thirdPartyDir, "credits.json"), "utf8"));
const rule = "=".repeat(78);
const out = [
  "THIRD-PARTY NOTICES",
  "",
  "This app includes or uses the third-party code, fonts, models, sounds and",
  "open source packages listed below. Each is followed by its copyright notice",
  "and license text.",
  "",
  rule,
  "PART 1: CODE, FONTS, MODELS AND SOUNDS",
  rule,
];
for (const c of credits) {
  out.push("", rule, c.name, rule);
  out.push(c.copyright, `License: ${c.license}`);
  if (c.url) out.push(`Source: ${c.url}`);
  if (c.usedFor) out.push(`Used for: ${c.usedFor}`);
  for (const f of [c.licenseFile, c.extraFile].filter(Boolean)) {
    out.push("", readFileSync(join(thirdPartyDir, f), "utf8").trim());
  }
}
out.push("", "", rule, "PART 2: OPEN SOURCE PACKAGES", rule);
for (const p of packages) {
  out.push("", rule, `${p.name} ${p.version}`, rule);
  out.push(`License: ${p.license}`);
  if (p.author) out.push(`Author: ${p.author}`);
  if (p.url) out.push(`Source: ${p.url}`);
  if (p.note) out.push(p.note);
  for (const t of p.texts) out.push("", t);
  if (!p.texts.length)
    out.push("", `(No license file in the package; licensed under ${p.license}.)`);
  for (const n of p.notices) out.push("", "NOTICE:", "", n);
}
const txtPath = join(rootDir, "public/third-party-licenses.txt");
writeFileSync(txtPath, out.join("\n") + "\n");

console.log(
  `Wrote ${packages.length} packages and ${credits.length} credits ` +
    `(src/generated/third-party-licenses.json, ${relative(rootDir, txtPath)})`,
);
