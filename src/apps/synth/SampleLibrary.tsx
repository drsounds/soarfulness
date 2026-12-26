import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { noteName } from "@/apps/theremin/music";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import type { AppSettingsHandle } from "@/core/apps/useAppSettings";
import { PILL } from "./pill";
import { deleteSample, updateSample, useSamples, type SampleInfo } from "./sampleStore";
import type { SynthSettings } from "./settings";
import { useSampleUpload } from "./useSampleUpload";

/** The user's own sounds: upload, tune, use and delete. */
export function SampleLibrary({ synth }: { synth: AppSettingsHandle<SynthSettings> }) {
  const { t } = useTranslation();
  const samples = useSamples();
  const { upload, status } = useSampleUpload();
  const [removing, setRemoving] = useState<SampleInfo | null>(null);
  const v = synth.values;
  const hint =
    "max-w-[16rem] self-center text-center text-[10px] font-light leading-snug ui-ink-faint";
  const root = (s: SampleInfo, by: number) =>
    void updateSample(s.id, { rootNote: Math.max(0, Math.min(127, s.rootNote + by)) });

  return (
    <>
      <p className={hint}>{t("dial.synth.samplesHint")}</p>
      <button type="button" className={PILL} onClick={upload} disabled={status === "busy"}>
        {status === "busy" ? t("dial.synth.reading") : t("dial.synth.upload")}
      </button>
      {status !== "idle" && status !== "busy" && (
        <p role="status" className={hint}>
          {t(`dial.synth.uploadStatus.${status}`)}
        </p>
      )}
      {samples.map((s) => (
        <div
          key={s.id}
          className="flex w-full max-w-[22rem] flex-col gap-2 self-center rounded-xl border ui-line-2 px-3 py-2"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-xs ui-ink">{s.name}</span>
            <span className="shrink-0 text-[10px] ui-ink-faint">{s.duration.toFixed(1)} s</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className={`${PILL} ${v.synthGrainSample === s.id ? "ui-tint-2" : ""}`}
              aria-pressed={v.synthGrainSample === s.id}
              onClick={() => synth.patch({ synthGrainSample: s.id })}
            >
              {t("dial.synth.useAsGrains")}
            </button>
            <button
              type="button"
              className={`${PILL} ${v.synthIrSource === "sample" && v.synthIrSample === s.id ? "ui-tint-2" : ""}`}
              aria-pressed={v.synthIrSource === "sample" && v.synthIrSample === s.id}
              onClick={() => synth.patch({ synthIrSample: s.id, synthIrSource: "sample" })}
            >
              {t("dial.synth.useAsImpulse")}
            </button>
            <button
              type="button"
              className={PILL}
              aria-label={t("common.decreaseAria", { label: t("dial.synth.rootNote") })}
              onClick={() => root(s, -1)}
            >
              −
            </button>
            <span className="min-w-[2rem] text-center text-[11px] ui-ink-muted">
              {noteName(s.rootNote)}
            </span>
            <button
              type="button"
              className={PILL}
              aria-label={t("common.increaseAria", { label: t("dial.synth.rootNote") })}
              onClick={() => root(s, 1)}
            >
              +
            </button>
            <button type="button" className={PILL} onClick={() => setRemoving(s)}>
              {t("dial.synth.delete")}
            </button>
          </div>
        </div>
      ))}
      {removing &&
        createPortal(
          <ConfirmDialog
            open
            title={t("dial.synth.deleteTitle", { name: removing.name })}
            message={t("dial.synth.deleteMessage")}
            confirmLabel={t("dial.synth.delete")}
            cancelLabel={t("common.cancel")}
            onCancel={() => setRemoving(null)}
            onConfirm={() => {
              void deleteSample(removing.id);
              setRemoving(null);
            }}
          />,
          document.body,
        )}
    </>
  );
}
