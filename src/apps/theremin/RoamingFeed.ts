import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import {
  HAND_POINTS,
  type PictureFrame,
  type RoamingFrame,
  type RoamingLink,
  type RoamingMove,
  type Vec3,
} from "./types";

// The hands, body, steps and movements that the Roaming app (drsounds/roaming-android-app) follows.
// Its native tracking is much faster than the models in the web page. The Java side is
// RoamingBodyPlugin.java, which only exists in the Android app.

/** What the plugin sends for every picture: Roaming's landmark extras, flat. */
export type RawRoamingFrame = {
  left?: number[] | null;
  right?: number[] | null;
  body?: {
    height: number;
    speed: number;
    away: number;
    posture?: string;
    walking: boolean;
    steps: number;
    points?: number[] | null;
  } | null;
};

interface RoamingBodyPlugin {
  start(): Promise<void>;
  stop(): Promise<void>;
  openRoaming(): Promise<{ opened: boolean }>;
  addListener(
    event: "link",
    listener: (e: { state: RoamingLink }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: "frame",
    listener: (e: RawRoamingFrame) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: "motion",
    listener: (e: Partial<RoamingMove>) => void,
  ): Promise<PluginListenerHandle>;
}

const RoamingBody = registerPlugin<RoamingBodyPlugin>("RoamingBody");

/** True in Android apps new enough to listen to Roaming. */
export const roamingAvailable = () =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("RoamingBody");

/** Brings Roaming to the front, so that the user can start it there. */
export const openRoaming = () =>
  void RoamingBody.openRoaming().catch((e) => console.warn("[roaming]", e));

/**
 * Without news for this long, ms, what was seen last no longer counts. Roaming tells when the last
 * hand leaves, so this is for a camera that was taken from it.
 */
const STALE = 600;
/** Moves nobody asked for, as while the page is hidden, are forgotten beyond this many. */
const MOVES = 20;
const POSE_POINTS = 33;
const POSTURES = ["standing", "bending", "sitting", "lying"] as const;

/** Roaming's picture, upright on a phone held like the view. */
export const roamingPicture = (portrait: boolean): PictureFrame => ({
  width: portrait ? 480 : 640,
  height: portrait ? 640 : 480,
  mirrored: false,
  fov: 70,
});

/** Triplets to points. Null when it isn't a whole hand. */
function handOf(flat: number[] | null | undefined): Vec3[] | null {
  if (flat?.length !== HAND_POINTS * 3) return null;
  return Array.from({ length: HAND_POINTS }, (_, i) => ({
    x: flat[i * 3],
    y: flat[i * 3 + 1],
    z: flat[i * 3 + 2],
  }));
}

export function parseRoamingFrame(raw: RawRoamingFrame, at: number): RoamingFrame {
  const { body } = raw;
  const flat = body?.points;
  return {
    at,
    hands: [handOf(raw.left), handOf(raw.right)].filter((h) => h !== null),
    body:
      body && flat?.length === POSE_POINTS * 4
        ? {
            height: body.height,
            speed: body.speed,
            away: body.away,
            posture: POSTURES.find((p) => p === body.posture) ?? "standing",
            walking: body.walking,
            steps: body.steps,
            // Roaming measures from the lower left corner.
            points: Array.from({ length: POSE_POINTS }, (_, i) => ({
              x: flat[i * 4],
              y: 1 - flat[i * 4 + 1],
              z: flat[i * 4 + 2],
              visibility: flat[i * 4 + 3],
            })),
          }
        : null,
  };
}

export const parseRoamingMove = (raw: Partial<RoamingMove>): RoamingMove => ({
  type: raw.type ?? "idle",
  direction: raw.direction ?? "none",
  intensity: Math.min(1, Math.max(0, Number(raw.intensity) || 0)),
  source: raw.source ?? "step_sensor",
});
const STOPPED: RoamingMove = { type: "idle", direction: "none", intensity: 0, source: null };

/** Listens to Roaming until it is closed. */
export class RoamingFeed {
  private link: RoamingLink = "connecting";
  private frame: RoamingFrame | null = null;
  private moves: RoamingMove[] = [];
  private closed = false;
  private readonly handles: Promise<PluginListenerHandle>[];

  constructor(private readonly onLink: (link: RoamingLink) => void) {
    onLink(this.link);
    this.handles = [
      RoamingBody.addListener("link", ({ state }) =>
        // Tracking may be on for steps only, so for the hands it counts from the first picture.
        this.setLink(state === "tracking" ? "waiting" : state),
      ),
      RoamingBody.addListener("frame", (raw) => {
        if (this.closed) return;
        this.frame = parseRoamingFrame(raw, performance.now());
        this.setLink("tracking");
      }),
      RoamingBody.addListener("motion", (raw) => {
        this.moves = [...this.moves, parseRoamingMove(raw)].slice(-MOVES);
      }),
    ];
    RoamingBody.start().catch((e) => {
      console.error("[roaming] could not listen", e);
      this.setLink("missing");
    });
  }

  /** The newest picture's hands and body; null while nobody is in view. */
  latest(): RoamingFrame | null {
    const { frame } = this;
    if (!frame || performance.now() - frame.at > STALE) return null;
    return frame.hands.length || frame.body ? frame : null;
  }

  /** The steps and movements since the last call. */
  takeMoves(): RoamingMove[] {
    const { moves } = this;
    if (moves.length) this.moves = [];
    return moves;
  }

  close() {
    this.closed = true;
    for (const h of this.handles) void h.then((x) => x.remove()).catch(() => {});
    RoamingBody.stop().catch(() => {});
    this.onLink("off");
  }

  private setLink(link: RoamingLink) {
    if (this.closed) return;
    if (link !== "tracking") {
      this.frame = null;
      this.moves = [STOPPED];
    }
    if (link === this.link) return;
    this.link = link;
    this.onLink(link);
  }
}
