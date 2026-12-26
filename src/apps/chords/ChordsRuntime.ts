import { synthKeys } from "@/apps/synth/synthKeys";
import { thereminStage } from "@/apps/theremin/thereminStage";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { ChordPlayer, type ChordOptions } from "./ChordPlayer";
import { chordsLink } from "./chordsLink";
import { FingerReader } from "./fingers";
import { makesGesture, touchedFinger } from "./handGesture";
import { CHORD_SCALES } from "./harmony";
import type { ChordsSettings } from "./settings";

/**
 * Chords for the pitch hand and melodies for the volume hand, while the theremin plays. The notes
 * go through the synthesizer's keys, so its tone and its grains both play them.
 */
export class ChordsRuntime implements AppRuntime<ChordsSettings> {
  private readonly player = new ChordPlayer(synthKeys);
  private readonly fingers = new FingerReader();
  private gesture = false;

  constructor() {
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  frame({ time }: FrameContext, s: Readonly<ChordsSettings>) {
    const stage = thereminStage;
    if (!s.chordsOn || !stage.rig) return this.shutdown();
    const options: ChordOptions = {
      root: s.chordsRoot,
      scale: s.chordsScale,
      format: s.chordsFormat,
      progression: s.chordsProgression,
      riffs: s.chordsRiffs,
      tempo: s.chordsTempo,
      chordLevel: s.chordsLevel,
      melodyLevel: s.chordsMelodyLevel,
    };
    if (chordsLink.tapped) this.player.advance(options);
    chordsLink.tapped = false;

    const pitch = stage.hands.find((h) => h.role === "pitch");
    const other = s.chordsFingers ? stage.hands.find((h) => h.role === "volume") : undefined;
    this.gesture = !!pitch && makesGesture(pitch, s.chordsGesture, this.gesture);
    let finger: number | null = null;
    if (other?.touch) finger = touchedFinger(other, stage.pose);
    else if (other) finger = this.fingers.read(other.points);
    else this.fingers.reset();
    this.player.frame(
      {
        time,
        reach: stage.reach,
        note: stage.handNote,
        gesture: pitch ? this.gesture : null,
        touch: !!pitch?.touch,
        finger,
      },
      options,
    );

    stage.harmony = {
      notes: {
        chord: this.player.harmony(options),
        scale: { root: s.chordsRoot, steps: CHORD_SCALES[s.chordsScale] },
        free: null,
        silent: null,
      }[s.chordsLead],
      leadSilent: s.chordsLead === "silent",
      fullVolume: s.chordsFingers,
    };
    chordsLink.setNames(this.player.names(options));
  }

  shutdown() {
    this.player.silence();
    this.fingers.reset();
    this.gesture = false;
    thereminStage.harmony = null;
    chordsLink.tapped = false;
    chordsLink.setNames(null);
  }

  dispose() {
    this.shutdown();
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Without frames nobody would let go of the notes. */
  private readonly onVisibility = () => {
    if (document.hidden) this.player.silence();
  };
}
