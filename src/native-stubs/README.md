# Native stand-ins for web-only apps

Apps whose manifest says `"webOnly": true` are left out of the native
(Capacitor / Android) builds. When `build:capacitor` runs
(`EXCLUDE_WEB_ONLY_APPS=1`), `scripts/vite-plugin-web-only-apps.ts` answers
every import of such an app's files from outside the app with the file of
the same name here: inert stand-ins with the same exports and no feature
code. Only `import type` from the real app is allowed here (types vanish
from the bundle).

When a web-only app gains a new file that the host imports, add its
stand-in here, or the native build stops with an error naming it.
