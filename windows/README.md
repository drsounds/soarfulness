# Windows app (Microsoft Store)

The Windows app is a small Electron shell (`main.cjs`) around the same
offline web bundle the Capacitor Android app ships. It is packaged as MSIX
for the Microsoft Store by `.github/workflows/microsoft-store-build.yml`.
Only **Aquafulness** is set up so far.

## How it works

- The web bundle (`build-capacitor-web-bundle.yml`, the same artifact the
  Android build uses) is copied into `windows/web` and shipped as a plain
  folder next to the app (`resources/web`).
- `main.cjs` serves it under `app://bundle/`, a secure origin, so
  IndexedDB, service workers, WebGPU and the microphone and camera work
  like on the website. Paths without a file extension fall back to
  `index.html` (client-side routes).
- The edition is baked in at build time and added to the user agent as
  `AppEdition/aquafulness`, the tag the Android flavors use, so
  `src/core/apps/edition.ts` gives it the Aquafulness SKU and site.
- No live updates: new versions come through the Store.
- Links to other sites open in the default browser. F11 toggles fullscreen.

## Running the workflow

Actions > **Microsoft Store build** > Run workflow:

- `edition`: `aquafulness`.
- `submit`: `none` builds only (download the `aquafulness-msix` artifact),
  `draft` uploads a submission and leaves it as a draft in Partner Center,
  `commit` uploads it and sends it to certification.
- `version`: `x.y.z`, empty for `1.0.<run number>`. The Store needs every
  submission's version to be higher than the last one.

It builds x64 and arm64 packages, bundles them into
`Aquafulness-<version>.msixbundle` and zips that as
`Aquafulness-<version>.msixupload` (the file to upload by hand in Partner
Center, if you'd rather not let the workflow submit).

It is manual only. A Store submission goes through certification, and a
new one can't start while another is in certification, so publishing on
every merge like the Android build would mostly fail.

## One-time setup

### 1. Reserve the app in Partner Center

Partner Center > Apps and games > New product > MSIX or PWA app, and
reserve the name "Aquafulness". The Store API can't create an app, so this
and the first listing (description, screenshots, age rating, pricing) are
done by hand. The workflow only replaces the packages of later submissions.

### 2. Repository variables

Settings > Secrets and variables > Actions > **Variables**. The values are
on Partner Center > the app > Product management > **Product identity**.
They are not secret (they end up in the package), so they are variables,
not secrets.

| Variable | Partner Center field | Example |
| --- | --- | --- |
| `MSSTORE_AQUAFULNESS_IDENTITY_NAME` | Package/Identity/Name | `12345Spacify.Aquafulness` |
| `MSSTORE_PUBLISHER` | Package/Identity/Publisher | `CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX` |
| `MSSTORE_PUBLISHER_DISPLAY_NAME` | Package/Properties/PublisherDisplayName | `Spacify` |
| `MSSTORE_AQUAFULNESS_APP_ID` | Store ID | `9NXXXXXXXXXX` |

Without the identity variables the workflow still builds, with test values
(`Spacify.Aquafulness`, `CN=ms`), and warns that the Store will reject
that package.

### 3. Repository secrets, to submit

Partner Center > Account settings > User management > **Microsoft Entra
applications**: add an application with the Manager role and create a key.
Then, under Settings > Secrets and variables > Actions > **Secrets**:

| Secret | Where |
| --- | --- |
| `PARTNER_CENTER_TENANT_ID` | Tenant ID of the Entra application |
| `PARTNER_CENTER_CLIENT_ID` | Client (application) ID |
| `PARTNER_CENTER_CLIENT_SECRET` | The key's value |
| `PARTNER_CENTER_SELLER_ID` | Account settings > Legal info > Seller ID |

The `submit` job fails with a list of what is missing if any of these, or
the variables above, aren't set.

### 4. Optional: a sideload build

The Store signs the package itself, so the Store build is unsigned. To
also get a copy that installs outside the Store
(`Aquafulness-<version>-sideload.msixbundle`), set:

| Secret | Value |
| --- | --- |
| `WINDOWS_SIDELOAD_CERT_PFX_BASE64` | A code signing `.pfx`, base64 encoded, whose subject equals `MSSTORE_PUBLISHER` |
| `WINDOWS_SIDELOAD_CERT_PASSWORD` | Its password |

A self-signed certificate works for testing, once it is trusted on the PC
(Trusted People store).

## Store capabilities

`electron-builder.config.cjs` declares `runFullTrust` (required for
Electron), `internetClient`, `microphone` (voice) and `webcam`
(gestures). The Store asks you to justify `runFullTrust` on first
submission: "Electron desktop app (Win32) packaged as MSIX".

## Icons

`windows/build/aquafulness/` holds the Store tiles and the exe icon,
rendered from the Android adaptive icon layers
(`resources/aquafulness/icon_bg.png` + `icon_fg.png`). After an icon
change, re-run and commit:

```sh
python3 windows/scripts/make-tiles.py aquafulness
```

## Running it locally

```sh
bun run build:capacitor            # builds .output/public
rm -rf windows/web && cp -R .output/public windows/web
cd windows && npm ci && npm start
```

`npm run dist` builds the AppX packages, on Windows only.

## Adding another edition

Add it to `EDITIONS` in `electron-builder.config.cjs`, render its tiles
with `make-tiles.py`, and add it to the workflow's `edition` options and
its two `fromJSON` variable-name maps (`MSSTORE_<EDITION>_IDENTITY_NAME`,
`MSSTORE_<EDITION>_APP_ID`).
