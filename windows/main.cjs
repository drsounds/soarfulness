// Windows (Microsoft Store) shell: an Electron window around the same
// offline web bundle the Capacitor Android app ships (see README.md here and
// CAPACITOR_APP.md). Everything loads from the package, served under the
// app://bundle origin, so the app works offline like the APK does.
//
// The edition (Aquafulness, Soarfulness, Roamnium) is baked into package.json
// at build time (electron-builder.config.cjs extraMetadata.edition) and
// added to the user agent as `AppEdition/<id>`, the same tag the Android
// flavors use, so src/core/apps/edition.ts picks that edition's apps.
"use strict";

const { app, BrowserWindow, Menu, net, protocol, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const pkg = require("./package.json");
const EDITION = pkg.edition || "aquafulness";
const SCHEME = "app";
const HOST = "bundle";
const ORIGIN = `${SCHEME}://${HOST}`;

// Packaged: resources/web (electron-builder extraResources, outside the asar
// so media and wasm files are read straight from disk). Dev: windows/web.
const WEB_ROOT = app.isPackaged
  ? path.join(process.resourcesPath, "web")
  : path.join(__dirname, "web");

// Must run before `ready`. "standard" + "secure" makes app://bundle behave
// like an https origin (relative URLs, localStorage, IndexedDB, service
// workers, WebGPU and getUserMedia all need a secure context).
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      allowServiceWorkers: true,
      codeCache: true,
    },
  },
]);

app.userAgentFallback = `${app.userAgentFallback} AppEdition/${EDITION}`;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

/** The file for a request path, or index.html for app routes (SPA fallback). */
function resolveFile(urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    rel = urlPath;
  }
  const file = path.normalize(path.join(WEB_ROOT, rel));
  if (!file.startsWith(WEB_ROOT)) return null;
  try {
    const stat = fs.statSync(file);
    if (stat.isFile()) return file;
    if (stat.isDirectory()) {
      const index = path.join(file, "index.html");
      if (fs.existsSync(index)) return index;
    }
  } catch {
    // Not there: fall through.
  }
  // Paths without a file extension are client-side routes.
  if (!path.extname(rel)) return path.join(WEB_ROOT, "index.html");
  return null;
}

function registerProtocol() {
  protocol.handle(SCHEME, (request) => {
    const url = new URL(request.url);
    if (url.host !== HOST) return new Response("Not found", { status: 404 });
    const file = resolveFile(url.pathname);
    if (!file) return new Response("Not found", { status: 404 });
    // net.fetch on file:// sets the MIME type and handles Range requests
    // (audio/video seeking).
    return net.fetch(pathToFileURL(file).toString(), {
      headers: request.headers,
      bypassCustomProtocolHandlers: true,
    });
  });
}

function isInternal(url) {
  return url.startsWith(`${ORIGIN}/`) || url === ORIGIN;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    title: pkg.productName || "Aquafulness",
    icon: app.isPackaged
      ? path.join(__dirname, "icon.png")
      : path.join(__dirname, "build", EDITION, "icon.png"),
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.maximize();
  win.once("ready-to-show", () => win.show());

  // Links to other sites open in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) return { action: "allow" };
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (isInternal(url)) return;
    event.preventDefault();
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
  });

  // F11 toggles fullscreen, like a browser.
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  win.loadURL(`${ORIGIN}/`);
  return win;
}

app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Microphone (voice), camera (gestures), fullscreen, gamepads, wake lock:
  // the app asks only when a feature that needs it is turned on. Windows'
  // own privacy prompt still applies to the microphone and camera.
  const allowed = new Set([
    "media",
    "fullscreen",
    "pointerLock",
    "clipboard-sanitized-write",
    "window-management",
    "speaker-selection",
  ]);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(allowed.has(permission) && isInternal(details.requestingUrl || wc.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => {
    return allowed.has(permission) && (origin || "").startsWith(SCHEME + ":");
  });

  registerProtocol();
  createWindow();
});

app.on("window-all-closed", () => app.quit());
