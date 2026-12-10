import { useTranslation } from "react-i18next";
import { SettingRow } from "@/components/SettingRow";
import { Findable } from "@/components/settingsNav";
import type { LiveUpdateAutoApply } from "@/lib/liveUpdate";
import {
  formatBuiltAt,
  progressFraction,
  progressText,
  shortVersion,
  statusText,
} from "./liveUpdateStatus";
import { useLiveUpdate } from "./useLiveUpdate";

// UPPDATERING: the Android app's live updates (LiveUpdatePlugin.java). Shows
// which web bundle is running, an UPDATE NOW button with progress, and the
// automatic-update preferences, which the native side keeps on the device.
// Renders nothing in a browser.

const AUTO_APPLY: readonly LiveUpdateAutoApply[] = ["launch", "background", "now"];

export function LiveUpdatePanel() {
  const { t, i18n } = useTranslation();
  const lu = useLiveUpdate();
  if (!lu.available) return null;

  const k = (key: string) => `dial.liveUpdate.${key}`;
  const onOff = (v: boolean) => (v ? t("common.on") : t("common.off"));
  const hint =
    "max-w-[16rem] self-center text-center text-[10px] font-light leading-snug ui-ink-faint";
  const btn =
    "pointer-events-auto self-center rounded-full border px-3 py-1 text-[10px] tracking-[0.2em] ui-line-2 ui-press transition active:scale-95 disabled:opacity-40";

  const s = lu.state;
  const when = (iso?: string) => formatBuiltAt(iso, i18n.language);
  const host = s?.url ? s.url.replace(/^https?:\/\//, "").replace(/\/$/, "") : "";
  const running = s
    ? s.current
      ? t(k("running.downloaded"), {
          built: when(s.currentBuiltAt) || "?",
          version: shortVersion(s.current),
        })
      : t(k("running.installed"), {
          built: when(s.bundledBuiltAt) || "?",
          version: shortVersion(s.bundled) || "?",
        })
    : "…";
  const checking = lu.manual.kind === "checking" || !!s?.checking;
  const fraction = progressFraction(lu.progress);
  const prog = progressText(lu.progress);
  const status = statusText(s, lu.manual, (ms) =>
    new Date(ms).toLocaleString(i18n.language, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }),
  );
  const autoApply = s?.autoApply ?? "background";
  const applyIndex = Math.max(0, AUTO_APPLY.indexOf(autoApply));
  const applyLabel = (m: LiveUpdateAutoApply) => t(k(`apply.${m}`));

  return (
    <>
      <p className="mt-4 self-center text-[11px] tracking-[0.3em] ui-ink-muted">{t(k("title"))}</p>
      <p className={hint}>{t(k("intro"), { host: host || "—" })}</p>
      <Findable label={t(k("running.label"))}>
        <p className={hint} data-testid="live-update-running">
          <span className="tracking-[0.2em]">{t(k("running.label"))}</span>
          <br />
          {running}
          {s?.trial ? ` · ${t(k("running.trial"))}` : ""}
        </p>
      </Findable>
      {s?.pending && (
        <p className={hint}>
          {t(k("pending"), {
            built: when(s.pendingBuiltAt) || "?",
            version: shortVersion(s.pending),
          })}
        </p>
      )}
      <Findable label={t(k("updateNow"))}>
        <button
          type="button"
          className={btn}
          disabled={lu.busy}
          onClick={() => void lu.updateNow()}
          data-testid="live-update-now"
        >
          {lu.manual.kind === "applying"
            ? t(k("restarting"))
            : lu.manual.kind === "checking"
              ? t(k("updating"))
              : s?.pending
                ? t(k("switchNow"))
                : t(k("updateNow"))}
        </button>
      </Findable>
      {checking && (
        <div className="flex w-full max-w-[16rem] flex-col gap-1 self-center" role="status">
          <div className="h-1 w-full overflow-hidden rounded-full ui-line-2 border">
            <div
              className={
                "h-full rounded-full bg-current transition-[width] duration-150 " +
                (fraction === null ? "w-1/3 animate-pulse" : "")
              }
              style={fraction === null ? undefined : { width: `${Math.round(fraction * 100)}%` }}
            />
          </div>
          <p className={hint}>
            {t(k(prog.key), prog.params)}
            {lu.manual.kind !== "checking" ? ` ${t(k("progress.automatic"))}` : ""}
          </p>
        </div>
      )}
      {status && (
        <p className={hint} data-testid="live-update-status">
          {t(k(status.key), status.params)}
        </p>
      )}
      {lu.hasPreferences ? (
        <>
          <SettingRow
            label={t(k("autoCheck"))}
            value={onOff(!!s?.autoCheck)}
            onDec={() => void lu.setPreferences({ autoCheck: false })}
            onInc={() => void lu.setPreferences({ autoCheck: true })}
          />
          <SettingRow
            label={t(k("autoApply"))}
            value={applyLabel(autoApply)}
            onDec={() =>
              void lu.setPreferences({ autoApply: AUTO_APPLY[Math.max(0, applyIndex - 1)] })
            }
            onInc={() =>
              void lu.setPreferences({
                autoApply: AUTO_APPLY[Math.min(AUTO_APPLY.length - 1, applyIndex + 1)],
              })
            }
            options={AUTO_APPLY.map(applyLabel)}
            selectedIndex={applyIndex}
            onSelectIndex={(i) => void lu.setPreferences({ autoApply: AUTO_APPLY[i] })}
          />
          <p className={hint}>{t(k(`apply.${autoApply}Hint`))}</p>
        </>
      ) : (
        <p className={hint}>{t(k("oldApk"))}</p>
      )}
      {s?.current && (
        <Findable label={t(k("reset"))}>
          <button
            type="button"
            className={btn}
            disabled={lu.busy}
            onClick={() => void lu.resetToInstalled()}
          >
            {t(k("reset"))}
          </button>
        </Findable>
      )}
      <div className="mb-4" />
    </>
  );
}
