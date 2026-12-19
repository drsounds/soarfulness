import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { CLOUD_MASK_RES, decodeMask, encodeMask, paintMask, randomMask } from "./cloudLayers";

// MOLNSTRUKTUR: paint where a cloud layer has clouds, seen from above with
// north up. White = clouds, dark = clear sky. The map covers one tile of the
// layer (16 km for sky layers, 600 m under water) and repeats, so painting
// over an edge continues on the opposite side.

const VIEW = 256;
const COMMIT_MS = 120;

export function CloudMaskEditor({
  mask,
  color,
  onChange,
}: {
  mask: string;
  /** The layer's cloud color, used for painted cells. */
  color: string;
  onChange: (mask: string) => void;
}) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cellsRef = useRef<Float32Array>(decodeMask(mask));
  const draggingRef = useRef(false);
  const lastCommitRef = useRef(0);
  const sentRef = useRef(mask);
  const [brush, setBrush] = useState(3);
  const [erase, setErase] = useState(false);

  const draw = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const R = CLOUD_MASK_RES;
    const img = ctx.createImageData(R, R);
    const sky = [32, 74, 120];
    const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1] ?? "ffffff";
    const cloud = [0, 2, 4].map((o) => parseInt(hex.slice(o, o + 2), 16));
    const cells = cellsRef.current;
    for (let i = 0; i < R * R; i++) {
      const v = cells[i];
      for (let k = 0; k < 3; k++)
        img.data[i * 4 + k] = Math.round(sky[k] + (cloud[k] - sky[k]) * v);
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };

  // Outside edits (load, preset, reset, the buttons) replace the drawing.
  useEffect(() => {
    if (draggingRef.current || mask === sentRef.current) {
      draw();
      return;
    }
    sentRef.current = mask;
    cellsRef.current = decodeMask(mask);
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mask, color]);

  const commit = (force: boolean) => {
    const now = performance.now();
    if (!force && now - lastCommitRef.current < COMMIT_MS) return;
    lastCommitRef.current = now;
    const next = encodeMask(cellsRef.current);
    sentRef.current = next;
    onChange(next);
  };

  const dab = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CLOUD_MASK_RES;
    const y = ((e.clientY - rect.top) / rect.height) * CLOUD_MASK_RES;
    paintMask(cellsRef.current, x, y, brush, erase ? 0 : 1, 0.6);
    draw();
  };

  const set = (m: string) => {
    sentRef.current = m;
    cellsRef.current = decodeMask(m);
    draw();
    onChange(m);
  };

  const chip = (on: boolean) =>
    `rounded-full border px-2.5 py-1 text-[10px] font-light tracking-[0.15em] transition active:scale-95 ${
      on ? "ui-line-3 ui-tint-2 ui-ink" : "ui-line-2 ui-surface ui-ink-muted"
    }`;

  return (
    <div className="flex flex-col gap-2 py-2">
      <div className="text-[9px] font-light tracking-[0.28em] ui-ink-muted">
        {t("clouds3d.structure")}
        {mask === "" && ` · ${t("clouds3d.structureNone")}`}
      </div>
      <canvas
        ref={canvasRef}
        width={CLOUD_MASK_RES}
        height={CLOUD_MASK_RES}
        aria-label={t("clouds3d.structure")}
        className="cursor-crosshair touch-none rounded-xl border ui-line-2"
        style={{ width: VIEW, height: VIEW, maxWidth: "100%", imageRendering: "pixelated" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          dab(e);
          commit(true);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          dab(e);
          commit(false);
        }}
        onPointerUp={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          commit(true);
        }}
        onPointerCancel={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          commit(true);
        }}
      />
      <p className="ui-ink-muted text-xs font-light leading-snug">{t("clouds3d.structureHint")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={chip(!erase)} onClick={() => setErase(false)}>
          {t("clouds3d.paint")}
        </button>
        <button type="button" className={chip(erase)} onClick={() => setErase(true)}>
          {t("clouds3d.erase")}
        </button>
        <span className="pl-1 text-[9px] font-light tracking-[0.28em] ui-ink-muted">
          {t("clouds3d.brush")}
        </span>
        {[1, 2, 3, 5, 8].map((b) => (
          <button
            key={b}
            type="button"
            className={chip(brush === b)}
            onClick={() => setBrush(b)}
            aria-label={`${t("clouds3d.brush")} ${b}`}
          >
            {b}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={chip(false)} onClick={() => set(randomMask())}>
          {t("clouds3d.random")}
        </button>
        <button
          type="button"
          className={chip(false)}
          onClick={() => set(encodeMask(new Float32Array(CLOUD_MASK_RES * CLOUD_MASK_RES)))}
        >
          {t("clouds3d.clear")}
        </button>
        <button
          type="button"
          className={chip(false)}
          onClick={() => {
            const inv = decodeMask(sentRef.current).map((v) => 1 - v);
            set(encodeMask(inv));
          }}
        >
          {t("clouds3d.invert")}
        </button>
        <button type="button" className={chip(mask === "")} onClick={() => set("")}>
          {t("clouds3d.everywhere")}
        </button>
      </div>
    </div>
  );
}
