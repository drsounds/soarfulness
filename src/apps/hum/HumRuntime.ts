import { chordsGuest } from "@/apps/chords/chordsGuest";
import type { Song } from "@/apps/chords/song";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { thereminStage } from "@/apps/theremin/thereminStage";
import { noteName } from "@/apps/theremin/music";
import { compose } from "./compose";
import { HumMic, MicError } from "./HumMic";
import { HUM_OFF, humLink } from "./humLink";
import { PitchTracker } from "./PitchTracker";
import type { HumSettings } from "./settings";
import { loadSong, saveSong } from "./songStore";
import { Transcriber } from "./Transcriber";

/** Longest phrase, seconds. */
const LONGEST = 60;
/** Without frames for this long the page is out of sight, and the microphone goes off (ms). */
const OUT_OF_SIGHT = 1000;

/** Follows a humming voice for the chords, and makes songs of whole hummed phrases. */
export class HumRuntime implements AppRuntime<HumSettings> {
  private readonly tracker = new PitchTracker();
  private readonly transcriber = new Transcriber();
  private mic: HumMic | null = null;
  /** How the microphone was asked for, also while it opens or after it failed; null = off. */
  private asked: "echo" | "headphones" | null = null;
  /** Goes up when the microphone closes, so what was still under way can tell. */
  private session = 0;
  private song: Song | null = null;
  private recordedFrom: number | null = null;
  private lastFrame = 0;
  private running = false;

  constructor() {
    this.song = loadSong();
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  frame({ time }: FrameContext, s: Readonly<HumSettings>) {
    if (!s.humOn || !chordsGuest.options) return this.shutdown();
    if (!this.running) humLink.request = null;
    this.running = true;
    this.lastFrame = performance.now();
    this.keepMic(s.humHeadphones ? "headphones" : "echo");
    this.answer(time, s);

    const { mic } = this;
    // -20 dB for loud voices only, -60 dB for the softest.
    const floor = 10 ** (-(20 + s.humSensitivity * 40) / 20);
    const note = mic ? this.tracker.read(mic.read(), mic.sampleRate, time, floor) : null;
    const recording = this.recordedFrom !== null;
    chordsGuest.hum = {
      note,
      chords: !recording && s.humRole !== "melody",
      melody: !recording && s.humRole !== "chords",
      snap: s.humSnap,
      interval: s.humInterval,
      octave: s.humOctave,
      level: s.humLevel,
      recording,
    };
    if (recording) humLink.setStatus({ progress: Math.floor(time - this.recordedFrom!) });
    humLink.setStatus({
      note: note === null ? "" : noteName(note),
      hasSong: !!this.song,
      playing: !!chordsGuest.song,
    });
  }

  shutdown() {
    if (!this.running) return;
    this.running = false;
    this.closeMic();
    chordsGuest.hum = null;
    chordsGuest.song = null;
    humLink.setStatus(HUM_OFF);
  }

  dispose() {
    this.shutdown();
    this.transcriber.dispose();
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  private answer(time: number, s: Readonly<HumSettings>) {
    const { request } = humLink;
    humLink.request = null;
    if (this.recordedFrom !== null) {
      if (request === "record" || time - this.recordedFrom >= LONGEST) void this.finish(s);
      return;
    }
    if (request === "record" && this.mic && humLink.status().phrase !== "thinking") {
      try {
        this.mic.startRecording();
      } catch (e) {
        console.error("[hum] could not record", e);
        return humLink.setStatus({ phrase: "failed" });
      }
      chordsGuest.song = null;
      this.recordedFrom = time;
      humLink.setStatus({ phrase: "recording", progress: 0 });
    }
    if (request === "play") chordsGuest.song = chordsGuest.song ? null : this.song;
    if (request === "clear") {
      chordsGuest.song = this.song = null;
      saveSong(null);
    }
  }

  /** The phrase is over: Basic Pitch hears its notes, and they become a song that plays at once. */
  private async finish(s: Readonly<HumSettings>) {
    const { session, mic } = this;
    this.recordedFrom = null;
    humLink.setStatus({ phrase: "thinking", progress: 0 });
    try {
      const sound = await mic?.stopRecording();
      const heard = sound
        ? await this.transcriber.notesIn(sound, (done) => {
            if (session === this.session) humLink.setStatus({ progress: Math.round(done * 100) });
          })
        : [];
      const { options } = chordsGuest;
      if (session !== this.session || !options) return;
      const song = compose(heard, { ...options, snap: s.humSnap, key: s.humKey });
      // A phrase without notes leaves the song there was.
      if (!song) return humLink.setStatus({ phrase: "empty" });
      this.song = chordsGuest.song = song;
      saveSong(song);
      humLink.setStatus({ phrase: "idle" });
    } catch (e) {
      if (session !== this.session) return;
      console.error("[hum] the phrase could not be written down", e);
      humLink.setStatus({ phrase: "failed" });
    }
  }

  private keepMic(wanted: "echo" | "headphones") {
    if (this.mic && !this.mic.live) {
      this.closeMic();
      // Unplugged or taken back: don't ask again until it is switched off and on.
      this.asked = wanted;
      humLink.setStatus({ mic: "busy" });
    }
    if (this.asked === wanted) return;
    this.closeMic();
    this.asked = wanted;
    void this.openMic(wanted === "echo");
  }

  private async openMic(cancelEcho: boolean) {
    const { session } = this;
    const { rig } = thereminStage;
    if (!rig) return;
    humLink.setStatus({ mic: "starting" });
    try {
      const mic = await HumMic.open(rig.ctx, cancelEcho);
      if (session !== this.session) return mic.close();
      this.mic = mic;
      humLink.setStatus({ mic: "on" });
    } catch (e) {
      if (session !== this.session) return;
      console.warn("[hum]", e);
      humLink.setStatus({ mic: e instanceof MicError ? e.problem : "failed" });
    }
  }

  private closeMic() {
    this.session++;
    this.asked = null;
    this.mic?.close();
    this.mic = null;
    this.recordedFrom = null;
    this.tracker.reset();
    // A transcription under way is for a phrase nobody waits for any more.
    if (humLink.status().phrase === "thinking") this.transcriber.dispose();
    humLink.setStatus({ mic: "off", note: "", phrase: "idle", progress: 0 });
  }

  /** The next frame after coming back opens it again. */
  private readonly onVisibility = () => {
    if (!document.hidden) return;
    setTimeout(() => {
      if (document.hidden && this.running && performance.now() - this.lastFrame > OUT_OF_SIGHT)
        this.closeMic();
    }, OUT_OF_SIGHT * 2);
  };
}
