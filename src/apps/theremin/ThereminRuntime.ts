import type { HandLandmarkerResult } from "@mediapipe/tasks-vision";
import * as THREE from "three";
import type { AppRuntime, FrameContext } from "@/core/apps/types";
import { CameraError, CameraFeed } from "./CameraFeed";
import { CameraLayer } from "./CameraLayer";
import { HandSmoother } from "./HandSmoother";
import { HandsMesh } from "./HandsMesh";
import { HandTracker } from "./HandTracker";
import {
  assignRoles,
  coverFov,
  palmPoint,
  pinchOf,
  pitchPoint,
  placeHand,
  pointerHand,
} from "./handSpace";
import { INSTRUMENT_WIDTH, notesOf } from "./mapping";
import { PersonSegmenter } from "./PersonSegmenter";
import { RoamingFeed, roamingPicture } from "./RoamingFeed";
import { playsByTouch, sourceOf, type ThereminCamera, type ThereminSettings } from "./settings";
import { ThereminAudio } from "./ThereminAudio";
import { thereminLink } from "./thereminLink";
import { ThereminModel } from "./ThereminModel";
import { ThereminPlayer } from "./ThereminPlayer";
import { thereminStage } from "./thereminStage";
import type {
  CameraView,
  Hand,
  HandRole,
  InstrumentPose,
  PictureFrame,
  RoamingFrame,
  Vec3,
} from "./types";

/** Field of view along the picture's long side, degrees: about right for phones and webcams. */
const CAMERA_FOV = 65;
/** How far in front of the camera the instrument stands, metres. */
const DISTANCE = 0.5;
/** Keeps playing through this many seconds of lost tracking (a blurred frame or two). */
const HOLD_SECONDS = 0.2;
const HAND_SMOOTHING = 0.45;
/** How much of the brightness is left at the darkest. */
const MUFFLED = 0.35;
/** Seconds between looks for the person: the mask can lag a little, the hands can't. */
const MASK_INTERVAL = { normal: 1 / 16, lowEnd: 1 / 8 };
/** Without a camera the view is framed as if there was a widescreen one. */
const VIRTUAL_VIDEO = { width: 1280, height: 720, mirrored: false, fov: CAMERA_FOV };

/**
 * The theremin over the water: the camera picture, the instrument and the hands, drawn with their
 * own still camera on top of the finished frame, so waves and camera modes never move the
 * instrument. The host calls frame() with the other apps and render() after its own drawing.
 */
export class ThereminRuntime implements AppRuntime<ThereminSettings> {
  private readonly scene = new THREE.Scene();
  private readonly view = new THREE.PerspectiveCamera(50, 1, 0.01, 10);
  private readonly layer = new CameraLayer();
  private readonly model = new ThereminModel();
  private readonly handsMesh = new HandsMesh();
  private readonly overlay = new THREE.Group();
  private readonly player = new ThereminPlayer();
  private readonly audio = new ThereminAudio();
  private readonly smoothers = { pitch: new HandSmoother(), volume: new HandSmoother() };
  private readonly ray = new THREE.Vector3();
  private pose: InstrumentPose = { x: 0, y: 0, z: -DISTANCE, scale: 1, flipped: false };
  private hands: Hand[] = [];
  private single: HandRole | null = null;

  /** While Roaming watches. Android gives the camera to one app at a time, so ours stays closed. */
  private roaming: RoamingFeed | null = null;
  private roamingSeen: RoamingFrame | null = null;

  private feed: CameraFeed | null = null;
  /** The camera asked for, also while it opens or after it failed (so it isn't retried forever). */
  private asked: ThereminCamera = "off";
  /** Bumped by every open and close, so a slow getUserMedia can tell it is no longer wanted. */
  private session = 0;
  private tracker: HandTracker | null = null;
  private segmenter: PersonSegmenter | null = null;
  /** Bumped when the models are let go, so one still loading is let go too. */
  private models = 0;

  private active = false;
  private lastVideoTime = -1;
  private lastSeen = -Infinity;
  private lastMask = -Infinity;
  private lastFrame = 0;
  private pointersWereDown = false;

  constructor() {
    const key = new THREE.DirectionalLight(0xfff0e0, 2.4);
    key.position.set(-0.5, 1.2, 1);
    const rim = new THREE.DirectionalLight(0x9bd0ff, 1.4);
    rim.position.set(1, 0.6, -0.6);
    this.scene.add(
      key,
      rim,
      new THREE.HemisphereLight(0xdfeeff, 0x1a2a30, 1.3),
      this.layer.mesh,
      this.model.group,
      this.model.beams,
      this.handsMesh.group,
      this.overlay,
    );
    thereminStage.overlay = this.overlay;
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  frame(frame: FrameContext, s: Readonly<ThereminSettings>) {
    if (!s.thereminOn) return this.shutdown();
    this.active = true;
    this.lastFrame = performance.now();
    this.audio.start();
    const width = frame.viewportHeight * frame.camera.aspect;
    this.keepSource(s, width < frame.viewportHeight);
    this.frameView(width, frame.viewportHeight);
    this.pose = this.poseFor(s);
    this.readHands(frame.time, s);
    this.drawPicture(frame, s);

    const { body } = thereminStage;
    const pitch = this.hands.find((h) => h.role === "pitch");
    const volume = this.hands.find((h) => h.role === "volume");
    this.player.play(pitch, volume, this.pose, s, frame.dt, thereminStage.harmony, body);
    const muffle = 1 - (1 - MUFFLED) * (pitch ? 0 : (body?.muffled ?? 0));
    this.audio.update(this.player.hz, this.player.gain, frame.audioOn, {
      ...s,
      thereminBrightness: s.thereminBrightness * muffle,
    });
    thereminStage.rig = this.audio.rig;
    thereminStage.hz = this.player.hz;
    thereminStage.gain = this.player.gain;
    thereminStage.reach = this.player.reach;
    thereminStage.handNote = this.player.handNote;
    thereminStage.hands = this.hands;
    thereminStage.pose = this.pose;
    const tuning = { ...s, notes: thereminStage.harmony?.notes };
    thereminStage.notes = notesOf(tuning);
    thereminStage.view = this.cameraView();

    this.model.setPose(this.pose);
    this.model.setGuide(s.thereminGuideOn, s.thereminReach / 100, tuning);
    // A whole body plays without the instrument, unless a finger reaches for it.
    this.model.setOpacity(body && !this.hands.length ? 0 : s.thereminInstrumentOpacity);
    this.model.setHeight(thereminStage.harmony?.height ?? null);
    this.model.update(
      this.pose,
      pitch ? pitchPoint(pitch) : null,
      volume ? palmPoint(volume) : null,
      this.player.gain,
    );
    this.handsMesh.group.visible = this.model.beams.visible = s.thereminHandsOn;
  }

  /** Draws the theremin over what is on the screen. */
  render(renderer: THREE.WebGLRenderer) {
    if (!this.active) return;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.view);
    renderer.autoClear = autoClear;
  }

  shutdown() {
    if (!this.active) return;
    this.active = false;
    this.closeRoaming();
    this.closeCamera();
    this.player.silence();
    this.audio.stop();
    thereminStage.rig = null;
    thereminStage.gain = thereminStage.reach = 0;
    thereminStage.hands = [];
    thereminStage.view = null;
    thereminLink.pointers.clear();
  }

  dispose() {
    this.shutdown();
    if (thereminStage.overlay === this.overlay) thereminStage.overlay = null;
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.models++;
    this.tracker?.dispose();
    this.segmenter?.dispose();
    this.tracker = this.segmenter = null;
    thereminLink.setStatus({ hands: "idle", background: "idle" });
    this.audio.dispose();
    this.layer.dispose();
    this.model.dispose();
    this.handsMesh.dispose();
  }

  // ---- Roaming ----

  private keepSource(s: Readonly<ThereminSettings>, portrait: boolean) {
    if (sourceOf(s) === "camera") {
      this.closeRoaming();
      return this.keepCamera(s.thereminCamera);
    }
    this.keepCamera("off");
    this.roaming ??= new RoamingFeed((roaming) => thereminLink.setStatus({ roaming }));
    thereminStage.roaming = {
      frame: this.roaming.latest(),
      moves: this.roaming.takeMoves(),
      picture: roamingPicture(portrait),
    };
  }

  private closeRoaming() {
    if (!this.roaming) return;
    this.roaming.close();
    this.roaming = null;
    this.roamingSeen = null;
    thereminStage.roaming = null;
    this.dropHands();
  }

  // ---- camera and models ----

  private keepCamera(wanted: ThereminCamera) {
    if (this.feed && !this.feed.live) {
      this.closeCamera();
      this.asked = wanted;
      thereminLink.setStatus({ camera: "busy" });
    }
    if (this.asked === wanted) return;
    this.closeCamera();
    this.asked = wanted;
    if (wanted !== "off") void this.openCamera(wanted);
  }

  private async openCamera(facing: "user" | "environment") {
    const { session } = this;
    thereminLink.setStatus({ camera: "starting" });
    try {
      const feed = await CameraFeed.open(facing);
      if (session !== this.session) return feed.close();
      this.feed = feed;
      this.layer.setFeed(feed);
      thereminLink.setStatus({ camera: "on" });
      void this.loadTracker();
    } catch (e) {
      if (session !== this.session) return;
      console.warn("[theremin]", e);
      thereminLink.setStatus({ camera: e instanceof CameraError ? e.problem : "failed" });
    }
  }

  private closeCamera() {
    this.session++;
    this.asked = "off";
    this.feed?.close();
    this.feed = null;
    this.layer.setFeed(null);
    this.lastVideoTime = -1;
    this.lastMask = -Infinity;
    if (this.segmenter) this.segmenter.fresh = false;
    this.dropHands();
    // A model that failed gets another try with the next camera.
    const { hands, background } = thereminLink.status();
    thereminLink.setStatus({
      camera: "off",
      hands: hands === "failed" ? "idle" : hands,
      background: background === "failed" ? "idle" : background,
    });
  }

  private async loadTracker() {
    if (thereminLink.status().hands !== "idle") return;
    const { models } = this;
    thereminLink.setStatus({ hands: "loading" });
    try {
      const tracker = await HandTracker.create();
      if (models !== this.models) return tracker.dispose();
      this.tracker = tracker;
      thereminLink.setStatus({ hands: "ready" });
    } catch (e) {
      console.error("[theremin] the hand model could not load", e);
      if (models === this.models) thereminLink.setStatus({ hands: "failed" });
    }
  }

  private async loadSegmenter() {
    if (thereminLink.status().background !== "idle") return;
    const { models } = this;
    thereminLink.setStatus({ background: "loading" });
    try {
      const segmenter = await PersonSegmenter.create();
      if (models !== this.models) return segmenter.dispose();
      this.segmenter = segmenter;
      thereminLink.setStatus({ background: "ready" });
    } catch (e) {
      console.error("[theremin] the background model could not load", e);
      if (models === this.models) thereminLink.setStatus({ background: "failed" });
    }
  }

  /**
   * Out of sight, the camera goes off. Not at once: in Picture-in-Picture the page can be hidden
   * while the bath goes on in its own window, and then frames keep coming. The next frame after
   * coming back opens it again.
   */
  private readonly onVisibility = () => {
    if (!document.hidden) return;
    setTimeout(() => {
      if (document.hidden && this.feed && performance.now() - this.lastFrame > 1000)
        this.closeCamera();
    }, 2000);
  };

  // ---- picture ----

  /** The picture that what is drawn has to line up with. */
  private picture(): PictureFrame {
    if (thereminStage.roaming) return thereminStage.roaming.picture;
    if (!this.feed?.video.videoWidth) return VIRTUAL_VIDEO;
    const { video, mirrored } = this.feed;
    return { width: video.videoWidth, height: video.videoHeight, mirrored, fov: CAMERA_FOV };
  }

  private cameraView(): CameraView | null {
    if (!this.feed || this.feed.video.readyState < 2) return null;
    return { video: this.feed.video, ...this.picture() };
  }

  /** Lines the 3D camera up with the picture and crops the picture to cover the view. */
  private frameView(width: number, height: number) {
    if (!width || !height) return;
    const picture = this.picture();
    const aspect = width / height;
    const fov = coverFov(picture, { width, height }, picture.fov);
    if (Math.abs(this.view.fov - fov) > 0.01 || Math.abs(this.view.aspect - aspect) > 0.001) {
      this.view.fov = fov;
      this.view.aspect = aspect;
      this.view.updateProjectionMatrix();
    }
    this.layer.fit(picture.width / picture.height, aspect, picture.mirrored);
  }

  private drawPicture(frame: FrameContext, s: Readonly<ThereminSettings>) {
    const video = this.feed?.video;
    if (!video || video.readyState < 2) return this.layer.hide();
    const shown = s.thereminVideoOpacity > 0;
    if (!s.thereminBgRemoval || !shown) {
      if (this.segmenter) this.segmenter.fresh = false;
      return this.layer.update(s.thereminVideoOpacity, null, 0);
    }
    if (!this.segmenter) {
      void this.loadSegmenter();
      // The room was asked to be left out, so it never flashes by while the model loads.
      return this.layer.hide();
    }
    const interval = frame.lowEnd ? MASK_INTERVAL.lowEnd : MASK_INTERVAL.normal;
    if (!this.segmenter.fresh || frame.time - this.lastMask >= interval) {
      this.lastMask = frame.time;
      try {
        this.segmenter.update(video, thereminStage.bodyBox);
      } catch (e) {
        // A model that breaks down must not take the bath with it.
        console.error("[theremin] background removal stopped", e);
        this.segmenter.dispose();
        this.segmenter = null;
        thereminLink.setStatus({ background: "failed" });
        return this.layer.hide();
      }
    }
    if (!this.segmenter.fresh) return this.layer.hide();
    this.layer.update(s.thereminVideoOpacity, this.segmenter.mask, s.thereminBgSoftness);
  }

  /** Where the instrument stands: placed in the view, and never wider than it. */
  private poseFor(s: Readonly<ThereminSettings>): InstrumentPose {
    const halfHeight = DISTANCE * Math.tan((this.view.fov * Math.PI) / 360);
    const halfWidth = halfHeight * this.view.aspect;
    const fit = Math.min(1, (halfWidth * 2 * 0.92) / INSTRUMENT_WIDTH);
    return {
      x: s.thereminX * halfWidth,
      y: s.thereminY * halfHeight,
      z: -DISTANCE,
      scale: Math.max(0.05, fit * s.thereminSize),
      flipped: s.thereminLeftHanded,
    };
  }

  // ---- hands ----

  private readHands(time: number, s: Readonly<ThereminSettings>) {
    const touching = playsByTouch(s) && thereminLink.pointers.size > 0;
    if (touching) {
      this.pointersWereDown = true;
      return this.setHands(this.pointerHands(), time, 0, true);
    }
    if (this.pointersWereDown) {
      this.pointersWereDown = false;
      this.dropHands();
    }
    // The whole body plays: its hands are too small to track, and it takes the time instead.
    if (thereminStage.body) return this.dropHands();
    if (thereminStage.roaming) return this.readRoaming(thereminStage.roaming.frame, time);
    const video = this.feed?.video;
    if (!video || !this.tracker || video.readyState < 2) return;
    if (video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;

    const picture = this.picture();
    let result: HandLandmarkerResult;
    try {
      result = this.tracker.detect(video);
    } catch (e) {
      console.error("[theremin] hand tracking stopped", e);
      this.tracker.dispose();
      this.tracker = null;
      thereminLink.setStatus({ hands: "failed" });
      return this.dropHands();
    }
    const placed: Vec3[][] = [];
    result.landmarks.forEach((image, i) => {
      const hand = placeHand(
        image,
        result.worldLandmarks[i],
        picture,
        picture.fov,
        picture.mirrored,
      );
      if (hand) placed.push(hand);
    });
    if (placed.length > 0) {
      this.lastSeen = time;
      this.setHands(placed, time, HAND_SMOOTHING);
    } else if (this.hands.length > 0 && time - this.lastSeen > HOLD_SECONDS) {
      this.dropHands();
    }
  }

  /** Roaming has already placed and smoothed the hands, and held them through a blurred picture. */
  private readRoaming(frame: RoamingFrame | null, time: number) {
    if (!frame?.hands.length) return this.dropHands();
    if (frame === this.roamingSeen && this.hands.length > 0) return;
    this.roamingSeen = frame;
    this.setHands(frame.hands, time, 0);
  }

  private setHands(placed: Vec3[][], time: number, smoothing: number, touch = false) {
    const roles = assignRoles(placed, this.pose, this.single);
    this.single = roles.length === 1 ? roles[0] : null;
    this.hands = placed.slice(0, 2).map((raw, i) => {
      const role = roles[i];
      const points = this.smoothers[role].apply(raw, smoothing, time);
      return { role, points, pinch: pinchOf(points), touch };
    });
    this.handsMesh.update(this.hands);
  }

  private dropHands() {
    this.smoothers.pitch.reset();
    this.smoothers.volume.reset();
    this.single = null;
    if (this.hands.length === 0) return;
    this.hands = [];
    this.handsMesh.update(this.hands);
  }

  /** Fingers or mouse on the glass, projected onto the plane the instrument stands in. */
  private pointerHands(): Vec3[][] {
    const { z, scale, flipped } = this.pose;
    return [...thereminLink.pointers.values()].slice(0, 2).map((p) => {
      this.ray.set(p.x * 2 - 1, 1 - p.y * 2, 0.5).unproject(this.view);
      this.ray.multiplyScalar(z / this.ray.z);
      return pointerHand(this.ray, scale, flipped);
    });
  }
}
