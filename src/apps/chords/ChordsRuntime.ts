import { pitchPoint } from "@/apps/theremin/handSpace";
import { stepAtHeight } from "@/apps/theremin/mapping";
import { synthKeys } from "@/apps/synth/synthKeys";
import { thereminStage } from "@/apps/theremin/thereminStage";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { gridOf } from "./BeatClock";
import { ChordPlayer, type ChordOptions } from "./ChordPlayer";
import { chordsGuest } from "./chordsGuest";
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
  private readonly chordFingers = new FingerReader();
  private gesture = false;
  private height = 0;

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
      gap: s.chordsGap,
      tempo: s.chordsTempo,
      meter: s.chordsMeter,
      chordGrid: gridOf(s.chordsTiming, s.chordsMeter),
      melodyGrid: gridOf(s.chordsMelodyTiming, s.chordsMeter),
      chordLevel: s.chordsLevel,
      melodyLevel: s.chordsMelodyLevel,
    };
    if (chordsLink.tapped) this.player.advance();
    chordsLink.tapped = false;
    chordsGuest.options = options;

    const pitch = stage.hands.find((h) => h.role === "pitch");
    const other = s.chordsFingers ? stage.hands.find((h) => h.role === "volume") : undefined;
    this.gesture = !!pitch && makesGesture(pitch, s.chordsGesture, this.gesture);
    this.height = pitch ? stepAtHeight(pitchPoint(pitch), stage.pose, this.height) : 0;
    // A finger on the screen has no others to bend.
    const bending = s.chordsBends && pitch && !pitch.touch;
    if (bending) this.chordFingers.read(pitch.points);
    else this.chordFingers.reset();
    // Pinching bends the index finger too, and that isn't meant for its note.
    const pinching = s.chordsGesture === "pinch" && !!pitch && pitch.pinch > 0.5;
    let finger: number | null = null;
    if (other?.touch) finger = touchedFinger(other, stage.pose);
    else if (other) finger = this.fingers.read(other.points);
    else this.fingers.reset();
    this.player.frame(
      {
        time,
        reach: stage.reach,
        note: stage.handNote,
        noteShift: s.chordsHeight === "note" ? this.height : 0,
        chordShift: s.chordsHeight === "chord" ? this.height : 0,
        bends: this.chordFingers.held.filter((f) => !(pinching && f === 0)),
        // Down in the lower half of the rod, up in the rest.
        bendBy: this.height || 1,
        // A whole body plays chords too, without hands to make a gesture with.
        gesture: pitch ? this.gesture : stage.body ? false : null,
        touch: !!pitch?.touch,
        finger,
        hum: chordsGuest.hum,
        song: chordsGuest.song,
      },
      options,
    );

    const inTime = s.chordsMelodyTiming !== "off";
    stage.harmony = {
      notes: {
        chord: this.player.harmony(options),
        scale: { root: s.chordsRoot, steps: CHORD_SCALES[s.chordsScale] },
        free: null,
        silent: null,
      }[s.chordsLead],
      // In time, the hand is where it was on the beat, and is first heard on one.
      handNote: (inTime && this.player.lead?.note) || null,
      shift: this.player.lead?.shift ?? 0,
      height: s.chordsHeight === "off" && !bending ? null : this.height,
      leadSilent: s.chordsLead === "silent" || (inTime && !this.player.lead),
      fullVolume: s.chordsFingers,
    };
    chordsLink.setView({
      ...this.player.names(options),
      changes: this.player.changes(),
      riff: this.player.riff(options),
      waiting: this.player.waiting,
      beat: options.chordGrid || options.melodyGrid ? this.player.beatOf(s.chordsMeter) : null,
      meter: s.chordsMeter,
    });
  }

  shutdown() {
    this.player.silence();
    this.fingers.reset();
    this.chordFingers.reset();
    this.gesture = false;
    this.height = 0;
    thereminStage.harmony = null;
    chordsGuest.options = null;
    chordsLink.tapped = false;
    chordsLink.setView(null);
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
