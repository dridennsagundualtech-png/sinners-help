import { Check, Download, Trash2, X } from "@/components/icons";
import { useEffect } from "react";
import { Btn, ConfirmBtn, List, Section, Switch } from "@/components/app-ui";
import { COUNSEL_KEY, useCounselHistory, useCounselPrefs } from "@/lib/counsel/history";
import {
  AI_MODEL,
  aiSupported,
  cancelDownload,
  checkModel,
  deleteModel,
  downloadModel,
  useAiStatus,
} from "@/lib/counsel/llm";
import {
  NATIVE_MODEL,
  cancelNativeAiDownload,
  downloadNativeAi,
  removeNativeAi,
  setNativeAiEnabled,
  useNativeAi,
} from "@/lib/counsel/native-ai";
import { deleteWithUndo } from "@/lib/undo";
import { t } from "@/lib/lang";

const mb = (n: number) => Math.round(n / (1024 * 1024));
const gb = (megabytes: number) => (megabytes / 1024).toFixed(1);

export function Progress({
  loaded,
  total,
  label,
  onCancel,
  cancelLabel,
}: {
  loaded: number;
  total: number;
  label: string;
  onCancel?: (() => void) | undefined;
  cancelLabel: string;
}) {
  const pct = total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
  return (
    <div className="mt-3">
      <div
        className="h-2 overflow-hidden rounded-full bg-secondary"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-small text-muted-foreground">{label}</span>
        {onCancel && (
          <Btn variant="ghost" onClick={onCancel} className="px-3">
            <X className="size-4" aria-hidden /> {cancelLabel}
          </Btn>
        )}
      </div>
    </div>
  );
}

export function Downloaded() {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-small">
      <Check className="size-4 text-primary" aria-hidden /> {t("Downloaded", "Na-download na")}
    </p>
  );
}

/** The small AI (llm.ts): runs in the app on any phone. */
function SmallAi() {
  const status = useAiStatus();
  return (
    <div className="rounded-xl border p-4">
      <p className="font-semibold">{t("Small AI", "Maliit na AI")}</p>
      <p className="mt-1 text-small text-muted-foreground">
        {t(
          `${AI_MODEL.name}. Writes a few sentences from the verses on any phone. One-time download of about ${AI_MODEL.approxMB} MB.`,
          `${AI_MODEL.name}. Sumusulat ng ilang pangungusap mula sa mga talata sa kahit anong telepono. Isang beses na download, mga ${AI_MODEL.approxMB} MB.`,
        )}
      </p>
      {status.kind === "downloading" ? (
        <Progress
          loaded={status.loaded}
          total={status.total}
          label={`${mb(status.loaded)} / ${mb(status.total)} MB`}
          onCancel={cancelDownload}
          cancelLabel={t("Cancel", "Kanselahin")}
        />
      ) : status.kind === "ready" || status.kind === "loading" ? (
        <>
          <Downloaded />
          <ConfirmBtn
            className="mt-2"
            ask={t(
              "Remove the small AI? Using it again would need the whole download.",
              "Alisin ang maliit na AI? Kakailanganin ang buong download para magamit itong muli.",
            )}
            yes={t("Remove it", "Alisin")}
            onConfirm={() => void deleteModel()}
          >
            <Trash2 className="size-5" aria-hidden />{" "}
            {t(`Remove (${AI_MODEL.approxMB} MB)`, `Alisin (${AI_MODEL.approxMB} MB)`)}
          </ConfirmBtn>
        </>
      ) : (
        <>
          {status.kind === "error" && <p className="mt-2 text-rubric">{status.message}</p>}
          <Btn variant="outline" className="mt-3" onClick={() => void downloadModel()}>
            <Download className="size-5" aria-hidden />{" "}
            {status.kind === "error"
              ? t("Try again", "Subukang muli")
              : t(`Download (${AI_MODEL.approxMB} MB)`, `I-download (${AI_MODEL.approxMB} MB)`)}
          </Btn>
        </>
      )}
    </div>
  );
}

/**
 * The larger AI (native-ai.ts): only in the Android app, and only offered on phones with about
 * 6 GB of memory or more. Turning "Use the larger AI" on downloads it if needed.
 */
function LargerAi() {
  const { status, prefs } = useNativeAi();
  if (status.kind === "unavailable" && status.why === "browser") return null;
  const gbSize = gb(NATIVE_MODEL.approxMB);
  const offered = status.kind !== "unavailable" && status.kind !== "checking";

  return (
    <div className="rounded-xl border p-4">
      <p className="font-semibold">{t("Larger AI", "Mas malaking AI")}</p>
      <p className="mt-1 text-small text-muted-foreground">
        {t(
          `${NATIVE_MODEL.name}. Writes clearer reflections, for phones with 6 GB of memory or more. One-time download of about ${gbSize} GB (Wi-Fi recommended).`,
          `${NATIVE_MODEL.name}. Mas malinaw na pagninilay, para sa teleponong may 6 GB na memory o higit pa. Isang beses na download, mga ${gbSize} GB (mas mabuti sa Wi-Fi).`,
        )}
      </p>

      {status.kind === "checking" && (
        <p className="mt-2 text-muted-foreground">
          {t("Checking this phone…", "Sinusuri ang telepono…")}
        </p>
      )}

      {status.kind === "unavailable" && (
        <p className="mt-2 text-muted-foreground">
          {status.why === "memory"
            ? t(
                `This phone has about ${gb(status.ramMB)} GB of memory, so the larger AI would be too slow or close the app. The small AI still works.`,
                `Mga ${gb(status.ramMB)} GB ang memory ng teleponong ito, kaya magiging masyadong mabagal ang mas malaking AI o maisasara nito ang app. Gumagana pa rin ang maliit na AI.`,
              )
            : t(
                "This phone or app build cannot run the larger AI. The small AI still works.",
                "Hindi kaya ng teleponong ito o ng build na ito ang mas malaking AI. Gumagana pa rin ang maliit na AI.",
              )}
        </p>
      )}

      {offered && (
        <List className="mt-3">
          <Switch
            label={t("Use the larger AI", "Gamitin ang mas malaking AI")}
            detail={
              status.kind === "ready"
                ? t(
                    "For reflections in Ask Scripture. Off: the small AI is used.",
                    "Para sa mga pagninilay sa Magtanong. Naka-off: ang maliit na AI ang gagamitin.",
                  )
                : t("Turning it on downloads it first.", "Kapag in-on, ida-download muna ito.")
            }
            checked={prefs.enabled}
            onChange={(v) => {
              setNativeAiEnabled(v);
              if (v && (status.kind === "none" || status.kind === "error")) void downloadNativeAi();
              if (!v && status.kind === "downloading") void cancelNativeAiDownload();
            }}
          />
        </List>
      )}

      {status.kind === "downloading" && (
        <Progress
          loaded={status.loaded}
          total={status.total}
          label={
            status.checking
              ? t("Checking the file…", "Sinusuri ang file…")
              : `${mb(status.loaded)} / ${mb(status.total)} MB`
          }
          onCancel={
            status.checking
              ? undefined
              : () => {
                  setNativeAiEnabled(false);
                  void cancelNativeAiDownload();
                }
          }
          cancelLabel={t("Pause", "I-pause")}
        />
      )}

      {(status.kind === "none" || status.kind === "error") && (
        <>
          {status.kind === "error" && <p className="mt-2 text-rubric">{status.message}</p>}
          <Btn variant="outline" className="mt-3" onClick={() => void downloadNativeAi()}>
            <Download className="size-5" aria-hidden />{" "}
            {status.kind === "none" && status.partBytes > 0
              ? t(
                  `Continue the download (${mb(status.partBytes)} MB done)`,
                  `Ituloy ang download (${mb(status.partBytes)} MB na)`,
                )
              : t(`Download (${gbSize} GB)`, `I-download (${gbSize} GB)`)}
          </Btn>
        </>
      )}

      {status.kind === "ready" && (
        <>
          <Downloaded />
          <ConfirmBtn
            className="mt-2"
            ask={t(
              "Remove the larger AI? Using it again would need the whole download.",
              "Alisin ang mas malaking AI? Kakailanganin ang buong download para magamit itong muli.",
            )}
            yes={t("Remove it", "Alisin")}
            onConfirm={() => void removeNativeAi()}
          >
            <Trash2 className="size-5" aria-hidden />{" "}
            {t(`Remove (${mb(status.bytes)} MB)`, `Alisin (${mb(status.bytes)} MB)`)}
          </ConfirmBtn>
        </>
      )}
    </div>
  );
}

/** Settings: Ask Scripture's privacy choices and both offline AIs. */
export function AskScriptureSettings() {
  const [prefs, setPrefs] = useCounselPrefs();
  const [history] = useCounselHistory();
  const forget = (keepSaved: boolean, onUndo?: () => void) => {
    const saved = new Set(history.filter((h) => h.saved).map((h) => h.id));
    deleteWithUndo(
      COUNSEL_KEY,
      (id) => !keepSaved || !saved.has(id),
      t("Questions deleted", "Nabura ang mga tanong"),
      onUndo,
    );
  };
  useEffect(() => {
    void checkModel();
  }, []);

  return (
    <Section title={t("Ask Scripture: privacy and AI", "Magtanong: privacy at AI")}>
      <List>
        <Switch
          label={t("Keep my questions on this phone", "Itago ang mga tanong ko sa teleponong ito")}
          detail={t(
            "Turn off to forget each question when you leave. Saved ones stay.",
            "I-off para makalimutan ang bawat tanong pag-alis mo. Mananatili ang mga naka-save.",
          )}
          checked={prefs.keep}
          onChange={(v) => {
            setPrefs({ keep: v });
            if (!v) forget(true, () => setPrefs({ keep: true }));
          }}
        />
        <Switch
          label={t("Write reflections automatically", "Awtomatikong sumulat ng pagninilay")}
          detail={t("When an offline AI is downloaded.", "Kapag may na-download nang offline AI.")}
          checked={prefs.autoReflect}
          onChange={(v) => setPrefs({ autoReflect: v })}
        />
        <Switch
          label={t("Use prepared answers", "Gamitin ang mga nakahandang sagot")}
          detail={t(
            "For common situations (guilt, anxiety, grief and others), show the answer written and checked beforehand. Turn off to let the AI answer every question.",
            "Sa mga karaniwang sitwasyon (pagkakasala, pag-aalala, pagdadalamhati at iba pa), ipakita ang sagot na isinulat at sinuri na. I-off para AI ang sumagot sa bawat tanong.",
          )}
          checked={prefs.prepared}
          onChange={(v) => setPrefs({ prepared: v })}
        />
      </List>
      {history.length > 0 && (
        <Btn variant="outline" className="mt-3" onClick={() => forget(false)}>
          <Trash2 className="size-5" aria-hidden />{" "}
          {t("Delete all questions", "Burahin lahat ng tanong")}
        </Btn>
      )}

      <p className="mb-2 mt-6 font-semibold">
        {t("Offline AI (optional)", "Offline AI (opsyonal)")}
      </p>
      <p className="mb-3 text-small text-muted-foreground">
        {t(
          "Questions about the prepared situations are answered with checked notes and need no AI, unless you turn off prepared answers above. For other questions, an AI on this phone can write a short reflection from the verses. Nothing you type is sent anywhere.",
          "Ang mga tanong tungkol sa mga nakahandang sitwasyon ay sinasagot ng mga sinuring tala at hindi kailangan ng AI, maliban kung i-off mo ang mga nakahandang sagot sa itaas. Para sa ibang tanong, maaaring sumulat ng maikling pagninilay mula sa mga talata ang AI sa teleponong ito. Walang ipinapadala kahit saan ang anumang isinusulat mo.",
        )}
      </p>
      <div className="grid gap-3">
        {aiSupported() && <SmallAi />}
        <LargerAi />
      </div>
    </Section>
  );
}
