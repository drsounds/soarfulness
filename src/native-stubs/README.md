# Native stand-ins for web-only apps and files

Apps whose manifest says `"webOnly": true` are left out of the native
(Capacitor / Android) builds. When `build:capacitor` runs
(`EXCLUDE_WEB_ONLY_APPS=1`), `scripts/vite-plugin-web-only-apps.ts` answers
every import of such an app's files from outside the app with the file of
the same name here: inert stand-ins with the same exports and no feature
code. Only `import type` from the real app is allowed here (types vanish
from the bundle).

An app that ships on native with only some files left out lists them in
`"webOnlyFiles"` instead; every import of those files, from inside the app
too, gets the stand-in of the same name here. SPELARE V2 does this: the
suit, belt and harness ship, the astral body (`AstralBody.ts`,
`astralAvailable.ts`) does not.

When a web-only app gains a new file that the host imports, or a new web-only
file is listed, add its stand-in here, or the native build stops with an
error naming it.
