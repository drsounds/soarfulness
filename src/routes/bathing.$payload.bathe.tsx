import { createFileRoute, useLoaderData } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import {
  Aquafulness,
  STORAGE_KEY,
  CAMERA_STORAGE_KEY,
  SEEDED_PAYLOAD_KEY,
  SEEDED_PAYLOAD_MAX,
  type CameraPose,
} from "@/routes/index";
import { InvalidBathLink } from "@/components/InvalidBathLink";
import { mergeLinkedDecorations } from "@/apps/decorations/decorations";
import { mergeLinkedSceneTransforms } from "@/apps/scene-transform/sceneTransform";
import { GAMEPAD_SETTING_KEYS } from "@/apps/gamepad/settings";
import { VOICE_SETTING_KEYS } from "@/apps/voice/settings";
import { PIP_DEVICE_KEYS } from "@/apps/pip/settings";
import { BODYMIN_SETTING_KEYS } from "@/apps/bodymin/settings";
import { CHORDS_SETTING_KEYS } from "@/apps/chords/settings";
import { HUM_SETTING_KEYS } from "@/apps/hum/settings";
import { SYNTH_SETTING_KEYS } from "@/apps/synth/settings";
import { THEREMIN_SETTING_KEYS } from "@/apps/theremin/settings";
import { ROAMING_DEVICE_KEYS } from "@/apps/roaming/settings";
import { startBatheNotification, stopBatheNotification } from "@/lib/batheNotification";

// The actual immersive experience behind a "bathing" link — as opposed to
// `/bathing/$payload` (bathing.$payload.index.tsx), which only shows a
// preview. The decoded payload comes from the parent route's loader
// (bathing.$payload.tsx); this route never re-decodes it.
export const Route = createFileRoute("/bathing/$payload/bathe")({
  component: BatheRoute,
});

function BatheRoute() {
  const { payload } = useLoaderData({ from: "/bathing/$payload" });
  const { payload: encoded } = Route.useParams();
  const hasPayload = Boolean(payload);
  useEffect(() => {
    if (!hasPayload) return;
    void startBatheNotification().catch(() => {});
    return () => {
      void stopBatheNotification().catch(() => {});
    };
  }, [encoded, hasPayload]);

  // Seeds the same localStorage keys the "/" route's own Aquafulness
  // component reads once at mount (see routes/index.tsx's loadSettings/
  // loadCameraPose), so by the time it renders below it boots straight into
  // this shared state — exactly as if the visitor had just imported a full
  // state file. Runs synchronously in the render body (guarded by this ref
  // so it only ever fires once per mount) rather than in an effect, since an
  // effect here would fire *after* the child Aquafulness below has already
  // rendered its own first pass and read the old values.
  const seeded = useRef(false);
  if (!seeded.current && typeof window !== "undefined" && payload) {
    seeded.current = true;
    try {
      let seededList: string[] = [];
      try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(SEEDED_PAYLOAD_KEY) ?? "[]");
        if (Array.isArray(parsed)) seededList = parsed.filter((e) => typeof e === "string");
      } catch {
        /* unreadable — seed as before */
      }
      if (!seededList.includes(encoded)) {
        // DEKORATIONER: the link's scenes are laid over the visitor's own
        // decoration layouts instead of wiping them (src/apps/decorations/decorations.ts).
        let stored: unknown;
        let storedTransforms: unknown;
        // GAMEPAD: the controller mapping belongs to this device, not to the
        // bath, so links never carry it (not in PRESET_ALL_FIELDS) and the
        // visitor's own gamepad* settings survive the seed. Same for the
        // ROAMING gesture map, the VOICE settings, PIP and
        // the THEREMIN (a link must never open the camera) with its SYNT, ACKORD and BODYMIN.
        const deviceLocal: Record<string, unknown> = {};
        try {
          const prev = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
          stored = prev?.decorations;
          storedTransforms = prev?.sceneTransformOverrides;
          for (const k of [
            ...GAMEPAD_SETTING_KEYS,
            ...ROAMING_DEVICE_KEYS,
            ...VOICE_SETTING_KEYS,
            ...PIP_DEVICE_KEYS,
            ...THEREMIN_SETTING_KEYS,
            ...SYNTH_SETTING_KEYS,
            ...CHORDS_SETTING_KEYS,
            ...HUM_SETTING_KEYS,
            ...BODYMIN_SETTING_KEYS,
          ])
            if (prev?.[k] !== undefined) deviceLocal[k] = prev[k];
        } catch {
          stored = undefined;
        }
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            ...payload.s,
            ...deviceLocal,
            decorations: mergeLinkedDecorations(stored, payload.s.decorations),
            // SCENPLACERING: the link's scene placement over the visitor's others.
            sceneTransformOverrides: mergeLinkedSceneTransforms(
              storedTransforms,
              payload.s.sceneTransformOverrides,
            ),
          }),
        );
        if (payload.c) {
          const pose: CameraPose = payload.c;
          window.localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(pose));
        }
        try {
          window.localStorage.setItem(
            SEEDED_PAYLOAD_KEY,
            JSON.stringify([encoded, ...seededList].slice(0, SEEDED_PAYLOAD_MAX)),
          );
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* quota or privacy mode — the bath still opens, just with whatever
         settings/pose were already there. */
    }
  }

  if (!payload) return <InvalidBathLink />;
  return <Aquafulness />;
}
