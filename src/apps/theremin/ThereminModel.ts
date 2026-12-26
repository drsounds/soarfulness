import * as THREE from "three";
import { ROLE_COLORS } from "./HandsMesh";
import { nearestScaleNote, NOTE_NAMES } from "./music";
import type { InstrumentPose, Vec3 } from "./types";
import {
  distanceOfNote,
  HEIGHT_STEPS,
  heightOfStep,
  notesOf,
  PITCH_ANTENNA,
  VOLUME_LOOP,
  type Tuning,
} from "./mapping";

const GUIDE_OPACITY = 0.8;
const CABINET = { width: 0.42, height: 0.07, depth: 0.13 };

/** The virtual theremin: a wooden cabinet, a rod, a loop, and light that shows the field. */
export class ThereminModel {
  readonly group = new THREE.Group();
  /** Drawn in scene space (not scaled or mirrored with the instrument). */
  readonly beams = new THREE.Group();
  private readonly guide = new THREE.Group();
  private guideKey = "";
  private opacity = -1;
  private readonly rod: THREE.MeshStandardMaterial;
  private readonly loop: THREE.MeshStandardMaterial;
  private readonly lamp: THREE.MeshBasicMaterial;
  /** Marks on the rod where the height of the hand moves its note. */
  private readonly steps: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly pitchBeam = beam(ROLE_COLORS.pitch);
  private readonly volumeBeam = beam(ROLE_COLORS.volume);
  private readonly wood = woodTexture();

  constructor() {
    const { width, height, depth } = CABINET;
    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ map: this.wood, roughness: 0.45, metalness: 0.05 }),
    );
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 0.62, height * 0.6),
      new THREE.MeshStandardMaterial({ color: 0x17111f, roughness: 0.35, metalness: 0.6 }),
    );
    panel.position.set(0, 0, depth / 2 + 0.0005);
    this.group.add(cabinet, panel);

    const knob = new THREE.CylinderGeometry(0.0085, 0.0095, 0.01, 24);
    const brass = new THREE.MeshStandardMaterial({
      color: 0xd9a65c,
      roughness: 0.3,
      metalness: 0.9,
    });
    for (const x of [-0.09, -0.045, 0, 0.045]) {
      const k = new THREE.Mesh(knob, brass);
      k.rotation.x = Math.PI / 2;
      k.position.set(x, 0, depth / 2 + 0.006);
      this.group.add(k);
    }
    this.lamp = new THREE.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.005, 16, 12), this.lamp);
    lamp.position.set(0.095, 0, depth / 2 + 0.003);
    this.group.add(lamp);

    const chrome = (glow: number) =>
      new THREE.MeshStandardMaterial({
        color: 0xe9ebf2,
        roughness: 0.18,
        metalness: 0.95,
        emissive: glow,
        emissiveIntensity: 0,
      });
    this.rod = chrome(ROLE_COLORS.pitch);
    this.loop = chrome(ROLE_COLORS.volume);

    const length = PITCH_ANTENNA.top - PITCH_ANTENNA.bottom;
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, length, 6, 16), this.rod);
    rod.position.set(PITCH_ANTENNA.x, PITCH_ANTENNA.bottom + length / 2, 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(VOLUME_LOOP.radius, 0.0042, 12, 48),
      this.loop,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(VOLUME_LOOP.x, VOLUME_LOOP.y, 0);
    // The loop's stem, from its edge to the cabinet's side.
    const from = VOLUME_LOOP.x + VOLUME_LOOP.radius;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 12), this.loop);
    const dx = -width / 2 + 0.02 - from;
    const dy = -VOLUME_LOOP.y + 0.01;
    stem.scale.y = Math.hypot(dx, dy);
    stem.position.set(from + dx / 2, VOLUME_LOOP.y + dy / 2, 0);
    stem.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    this.group.add(rod, ring, stem, this.guide);
    for (let n = -HEIGHT_STEPS; n <= HEIGHT_STEPS; n++) {
      const mark = new THREE.Mesh(
        new THREE.TorusGeometry(n === 0 ? 0.013 : 0.009, 0.0016, 8, 32),
        new THREE.MeshBasicMaterial({ toneMapped: false }),
      );
      mark.rotation.x = Math.PI / 2 - 0.35;
      mark.position.set(PITCH_ANTENNA.x, heightOfStep(n), 0);
      mark.visible = false;
      this.steps.push(mark);
      this.group.add(mark);
    }
    this.beams.add(this.pitchBeam, this.volumeBeam);
  }

  /** 0 hides it. The guide's lines and names fade with the wood and metal. */
  setOpacity(opacity: number) {
    this.group.visible = opacity > 0;
    if (opacity === this.opacity) return;
    this.opacity = opacity;
    this.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m) return;
      m.transparent = true;
      m.opacity = opacity * (this.guide.children.includes(o) ? GUIDE_OPACITY : 1);
    });
  }

  setPose(pose: InstrumentPose) {
    this.group.position.set(pose.x, pose.y, pose.z);
    // Left-handed is a mirror image. three.js flips the winding for a negative scale, and
    // sprites (the note names) ignore its sign, so they stay readable.
    this.group.scale.set(pose.flipped ? -pose.scale : pose.scale, pose.scale, pose.scale);
  }

  /** Shows the steps on the rod with the hand's own lit; null hides them. */
  setHeight(step: number | null) {
    this.steps.forEach((mark, i) => {
      mark.visible = step !== null;
      mark.material.color.setHex(i - HEIGHT_STEPS === step ? 0xffd9a0 : 0x6f6a80);
    });
  }

  /** Lights up with the sound and draws the lines from hands to antennas. */
  update(pose: InstrumentPose, pitchHand: Vec3 | null, volumeHand: Vec3 | null, gain: number) {
    this.rod.emissiveIntensity = pitchHand ? 0.25 + gain * 1.1 : 0;
    this.loop.emissiveIntensity = volumeHand ? 0.3 + (1 - gain) * 0.6 : 0;
    this.lamp.color.setRGB(0.35 + gain * 0.9, 0.12 + gain * 0.45, 0.08 + gain * 0.1);
    const side = pose.flipped ? -1 : 1;
    const y = (v: Vec3, lo: number, hi: number) =>
      Math.max(pose.y + lo * pose.scale, Math.min(pose.y + hi * pose.scale, v.y));
    if (pitchHand)
      place(this.pitchBeam, pitchHand, {
        x: pose.x + PITCH_ANTENNA.x * pose.scale * side,
        y: y(pitchHand, PITCH_ANTENNA.bottom, PITCH_ANTENNA.top),
        z: pose.z,
      });
    if (volumeHand)
      place(this.volumeBeam, volumeHand, {
        x: pose.x + VOLUME_LOOP.x * pose.scale * side,
        y: pose.y + VOLUME_LOOP.y * pose.scale,
        z: pose.z,
      });
    this.pitchBeam.visible = !!pitchHand;
    this.volumeBeam.visible = !!volumeHand;
    material(this.pitchBeam).opacity = 0.15 + gain * 0.7;
    material(this.volumeBeam).opacity = 0.35;
  }

  /** Lines where the scale's notes are, with the root notes named. */
  setGuide(visible: boolean, reach: number, tuning: Tuning) {
    this.guide.visible = visible;
    if (!visible) return;
    const { root: home, steps } = notesOf(tuning);
    const key = [reach, tuning.thereminLow, tuning.thereminHigh, home, ...steps].join();
    if (key === this.guideKey) return;
    this.guideKey = key;
    this.clearGuide();
    // New lines and names: give them the opacity again.
    this.opacity = -1;
    const low = Math.min(tuning.thereminLow, tuning.thereminHigh);
    const high = Math.max(tuning.thereminLow, tuning.thereminHigh);
    const base = PITCH_ANTENNA.bottom + 0.004;
    const points: number[] = [];
    for (let note = Math.ceil(low); note <= high; note++) {
      if (nearestScaleNote(note, steps, home) !== note) continue;
      const root = (((note - home) % 12) + 12) % 12 === 0;
      const x = PITCH_ANTENNA.x - distanceOfNote(note, reach, tuning);
      points.push(x, base, 0, x, base + (root ? 0.05 : 0.022), 0);
      if (!root) continue;
      const label = textSprite(`${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`);
      label.position.set(x, base + 0.063, 0);
      this.guide.add(label);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    this.guide.add(
      new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({
          color: 0xffd9b8,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
  }

  dispose() {
    this.clearGuide();
    for (const root of [this.group, this.beams])
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
    this.wood.dispose();
  }

  private clearGuide() {
    for (const o of [...this.guide.children]) {
      this.guide.remove(o);
      if (o instanceof THREE.Sprite) {
        o.material.map?.dispose();
        o.material.dispose();
      } else if (o instanceof THREE.LineSegments) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    }
  }
}

const material = (m: THREE.Mesh) => m.material as THREE.MeshBasicMaterial;

function beam(color: number) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0012, 0.0012, 1, 6, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.visible = false;
  return mesh;
}

const UP = new THREE.Vector3(0, 1, 0);
const direction = new THREE.Vector3();

function place(mesh: THREE.Mesh, a: Vec3, b: Vec3) {
  direction.set(b.x - a.x, b.y - a.y, b.z - a.z);
  const length = direction.length() || 1e-6;
  mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
  mesh.scale.set(1, length, 1);
}

function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function woodTexture() {
  return canvasTexture(512, 128, (c) => {
    c.fillStyle = "#6b3a1f";
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 90; i++) {
      const y = (i / 90) * 128;
      c.strokeStyle = i % 3 ? "rgba(40,18,8,0.22)" : "rgba(190,112,62,0.25)";
      c.lineWidth = 1 + (i % 4) * 0.5;
      c.beginPath();
      for (let x = 0; x <= 512; x += 16)
        c.lineTo(x, y + Math.sin(x * 0.012 + i * 0.7) * 3 + Math.sin(x * 0.05 + i) * 0.8);
      c.stroke();
    }
  });
}

function textSprite(text: string) {
  const map = canvasTexture(128, 64, (c) => {
    c.font = "bold 44px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 8;
    c.strokeStyle = "rgba(0,0,0,0.65)";
    c.strokeText(text, 64, 34);
    c.fillStyle = "#ffe6d0";
    c.fillText(text, 64, 34);
  });
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  sprite.scale.set(0.044, 0.022, 1);
  return sprite;
}
