import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Equalizer } from "./Equalizer";
import { EQ_BANDS, type EqualizerSettings } from "./settings";

const WIDTH = 300;
const HEIGHT = 90;
const RANGE_DB = 24;
const POINTS = 120;

/** The curve the current settings give, 20 Hz to 20 kHz. */
export function EqualizerCurve({ settings: s }: { settings: EqualizerSettings }) {
  const { t } = useTranslation();
  const [eq, setEq] = useState<Equalizer | null>(null);
  useEffect(() => setEq(new Equalizer(new OfflineAudioContext(1, 1, 48000))), []);
  const path = useMemo(() => {
    if (!eq) return "";
    eq.set(s, true);
    const hz = Float32Array.from({ length: POINTS }, (_, i) => 20 * 1000 ** (i / (POINTS - 1)));
    return eq
      .response(hz)
      .map((db, i) => {
        const y =
          HEIGHT / 2 - (Math.max(-RANGE_DB, Math.min(RANGE_DB, db)) / RANGE_DB) * (HEIGHT / 2);
        return `${i ? "L" : "M"}${((i / (POINTS - 1)) * WIDTH).toFixed(1)} ${y.toFixed(1)}`;
      })
      .join("");
  }, [eq, s]);
  const x = (hz: number) => (Math.log(hz / 20) / Math.log(1000)) * WIDTH;
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="w-full max-w-[22rem] self-center rounded-xl border ui-line-2 ui-tint-1 ui-ink"
      role="img"
      aria-label={t("dial.synth.eqCurve")}
    >
      <line x1="0" x2={WIDTH} y1={HEIGHT / 2} y2={HEIGHT / 2} stroke="currentColor" opacity="0.2" />
      {EQ_BANDS.map((b) => (
        <line
          key={b.key}
          x1={x(b.hz)}
          x2={x(b.hz)}
          y1="0"
          y2={HEIGHT}
          stroke="currentColor"
          opacity="0.1"
        />
      ))}
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
