import { chordsLink } from "@/apps/chords/chordsLink";
import { synthKeys } from "@/apps/synth/synthKeys";
import { thereminStage } from "@/apps/theremin/thereminStage";
import type { CameraView, PictureBox, RoamingFrame, RoamingView } from "@/apps/theremin/types";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { BodyMesh } from "./BodyMesh";
import { activityOf, BodyReader, type BodyReading, type Landmark } from "./BodyReader";
import { BodyVoice } from "./BodyVoice";
import { bodyminLink, type BodyminStatus } from "./bodyminLink";
import { MovementReader } from "./MovementReader";
import { PoseTracker } from "./PoseTracker";
import type { BodyminSettings } from "./settings";

/** A lost body is still drawn for this many seconds (a blurred frame or two). */
const HOLD_SECONDS = 0.3;
/** Seconds between looks at the camera in LOW GRAPHICS MODE. */
const LOW_END_INTERVAL = 1 / 15;
const KNEES_AND_ANKLES = [25, 26, 27, 28];

/**
 * Plays the theremin with the whole body: finds it in the theremin's camera picture and tells the
 * theremin what to play (thereminStage.body). Steps play notes through the synthesizer's keys.
 */
export class BodyminRuntime implements AppRuntime<BodyminSettings> {
  private readonly mesh = new BodyMesh();
  private readonly reader = new BodyReader();
  private readonly movement = new MovementReader();
  private readonly voice = new BodyVoice();
  private tracker: PoseTracker | null = null;
  private loading = false;
  private failed = false;
  private disposed = false;
  private playing = false;
  /** The picture the body is seen in, or Roaming, which sees it for us. */
  private source: HTMLVideoElement | "roaming" | null = null;
  private roamingSeen: RoamingFrame | null = null;
  private videoTime = -1;
  private lastLook = -Infinity;
  private lastSeen = -Infinity;
  private reading: BodyReading | null = null;
  private legs = true;

  constructor() {
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  frame({ time, dt, lowEnd }: FrameContext, s: Readonly<BodyminSettings>) {
    const { view, roaming, rig } = thereminStage;
    if (!s.bodyminOn || !rig || !(view || roaming)) return this.shutdown();
    const source = roaming ? "roaming" : view!.video;
    if (source !== this.source) {
      // Another camera sees the body from somewhere else.
      this.forget();
      this.source = source;
    }
    this.playing = true;
    if (this.mesh.group.parent !== thereminStage.overlay)
      thereminStage.overlay?.add(this.mesh.group);
    if (roaming) this.follow(roaming, time, dt, s);
    else if (!this.watch(view!, time, lowEnd, s)) return;
    thereminStage.body = this.voice.lead(this.reading, time, dt, {
      sensitivity: s.bodyminSensitivity,
      still: s.bodyminStill,
      turn: s.bodyminTurn,
      posture: s.bodyminPosture,
    });
    if (this.voice.lifts(time)) this.liftFoot();
    this.mesh.group.visible = s.bodyminFigure;
    this.mesh.glow(thereminStage.gain);
    bodyminLink.setStatus(this.status());
  }

  shutdown() {
    if (!this.playing) return;
    this.playing = false;
    this.forget();
    this.source = null;
    // Switching it off and on again gives a model that failed another try.
    this.failed = false;
    thereminStage.body = null;
    this.mesh.group.removeFromParent();
    bodyminLink.setStatus(null);
  }

  dispose() {
    this.disposed = true;
    this.shutdown();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.tracker?.dispose();
    this.tracker = null;
    this.mesh.dispose();
  }

  private async load() {
    if (this.loading || this.failed) return;
    this.loading = true;
    try {
      const tracker = await PoseTracker.create();
      if (this.disposed) tracker.dispose();
      else this.tracker = tracker;
    } catch (e) {
      console.error("[bodymin] the pose model could not load", e);
      this.failed = true;
    }
    this.loading = false;
  }

  /** Looks for the body in a new picture. False while there is no model to look with. */
  private watch(view: CameraView, time: number, lowEnd: boolean, s: Readonly<BodyminSettings>) {
    if (!this.tracker) {
      void this.load();
      // The hands play until the body can.
      thereminStage.body = null;
      bodyminLink.setStatus(this.failed ? "failed" : "loading");
      return false;
    }
    const interval = lowEnd ? LOW_END_INTERVAL : 0;
    if (view.video.currentTime !== this.videoTime && time - this.lastLook >= interval) {
      this.videoTime = view.video.currentTime;
      this.lastLook = time;
      this.look(view, time, s);
    }
    return !!this.tracker;
  }

  private look(view: CameraView, time: number, s: Readonly<BodyminSettings>) {
    let pose: { image: Landmark[]; world: Landmark[] } | null;
    try {
      pose = this.tracker!.detect(view.video);
    } catch (e) {
      // A model that breaks down must not take the bath with it.
      console.error("[bodymin] pose tracking stopped", e);
      this.tracker?.dispose();
      this.tracker = null;
      this.failed = true;
      this.forget();
      thereminStage.body = null;
      return;
    }
    const reading = pose && this.reader.read({ ...pose, aspect: view.width / view.height }, time);
    if (!pose || !reading) {
      if (time - this.lastSeen > HOLD_SECONDS) {
        this.reading = null;
        this.mesh.update(null, null);
        thereminStage.bodyBox = null;
      }
      return;
    }
    this.lastSeen = time;
    this.reading = reading;
    this.legs = seesLegs(pose.image);
    this.mesh.update(pose.image, view);
    thereminStage.bodyBox = boxAround(pose.image, view);
    if (reading.step) this.step(time, s);
  }

  /** Roaming has read the body already, or noticed steps and movements without seeing it. */
  private follow(roaming: RoamingView, time: number, dt: number, s: Readonly<BodyminSettings>) {
    const moved = this.movement.read(roaming.moves, time, dt);
    const frame = s.bodyminInput === "movement" ? null : roaming.frame;
    const body = frame?.body ?? null;
    if (!frame || !body) {
      this.roamingSeen = null;
      this.reading = s.bodyminInput === "body" ? null : moved;
      this.legs = true;
      this.mesh.update(null, null);
      if (this.reading?.step) this.step(time, s);
      return;
    }
    // Without the legs in the picture, the steps can still be felt or heard in the rhythm.
    this.legs = seesLegs(body.points);
    let step = !this.legs && s.bodyminInput === "auto" && !!moved?.step;
    if (frame !== this.roamingSeen) {
      const before = this.roamingSeen?.body?.steps ?? body.steps;
      step ||= body.steps > before;
      this.roamingSeen = frame;
      this.reading = { ...body, step };
      this.mesh.update(body.points, roaming.picture);
    }
    if (step) this.step(time, s);
  }

  private step(time: number, s: Readonly<BodyminSettings>) {
    const { harmony } = thereminStage;
    if (s.bodyminSteps === "chord" && harmony) chordsLink.tapped = true;
    else if (s.bodyminSteps !== "off" && s.bodyminStepLevel > 0) {
      this.liftFoot();
      synthKeys.on(this.voice.step(time, thereminStage.notes), s.bodyminStepLevel, "step");
    }
  }

  private liftFoot() {
    if (this.voice.foot === null) return;
    synthKeys.off(this.voice.foot, "step");
    this.voice.foot = null;
  }

  private forget() {
    this.liftFoot();
    this.reader.reset();
    this.movement.reset();
    this.roamingSeen = null;
    this.reading = null;
    this.videoTime = -1;
    this.mesh.update(null, null);
    thereminStage.bodyBox = null;
  }

  private status(): BodyminStatus {
    if (!this.reading) return this.source === "roaming" ? "unseen" : "nobody";
    return this.legs ? activityOf(this.reading) : "legs";
  }

  /** Without frames nobody would lift the foot. */
  private readonly onVisibility = () => {
    if (document.hidden) this.liftFoot();
  };
}

const seesLegs = (points: readonly Landmark[]) =>
  KNEES_AND_ANKLES.some((i) => (points[i].visibility ?? 1) > 0.4);

/** A square with the whole body and some air in it, for cutting the room away around it. */
function boxAround(points: readonly Landmark[], view: CameraView): PictureBox {
  const seen = points.filter((p) => (p.visibility ?? 1) > 0.4);
  const xs = seen.map((p) => p.x * view.width);
  const ys = seen.map((p) => p.y * view.height);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const side = Math.max(right - left, bottom - top) * 1.4;
  return {
    x: ((left + right) / 2 - side / 2) / view.width,
    y: ((top + bottom) / 2 - side / 2) / view.height,
    width: side / view.width,
    height: side / view.height,
  };
}
