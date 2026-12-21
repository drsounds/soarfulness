import { Capacitor } from "@capacitor/core";

// Whether this build shows the glowing astral body. Native builds replace
// this file (manifest "webOnlyFiles", src/native-stubs/player-v2/) with one
// that says false; and should a web bundle ever run inside the native app,
// the body stays hidden there too. The suit, belt and harness show anyway.
export const ASTRAL_BODY_AVAILABLE = !Capacitor.isNativePlatform();
