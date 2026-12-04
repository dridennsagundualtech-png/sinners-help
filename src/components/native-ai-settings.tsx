import { Download, Trash2, X } from "lucide-react";
import { Btn, List, Section, Switch } from "@/components/app-ui";
import {
  NATIVE_MODEL,
  cancelNativeAiDownload,
  downloadNativeAi,
  removeNativeAi,
  setNativeAiEnabled,
  useNativeAi,
} from "@/lib/counsel/native-ai";
import { t } from "@/lib/lang";

const mb = (n: number) => Math.round(n / (1024 * 1024));
const gb = (megabytes: number) => (megabytes / 1024).toFixed(1);

/**
 * Settings: the optional larger AI for Ask Scripture (lib/counsel/native-ai.ts). Only in the
 * Android app, and only offered on phones with about 6 GB of memory or more.
 */
export function NativeAiSettings() {
  const { status, prefs } = useNativeAi();
  if (status.kind === "unavailable" && status.why === "browser") return null;
  const gbSize = gb(NATIVE_MODEL.approxMB);

  return (
    <Section title={t("Larger AI for Ask Scripture", "Mas malaking AI para sa Magtanong")}>
      <p className="mb-3 text-muted-foreground">
        {t(
          `Optional. A larger offline AI (${NATIVE_MODEL.name}) writes clearer reflections for questions that do not match one of the prepared situations. It needs a phone with 6 GB of memory or more and a one-time download of about ${gbSize} GB (Wi-Fi recommended). Your questions never leave this phone.`,
          `Opsyonal. Ang mas malaking offline AI (${NATIVE_MODEL.name}) ay sumusulat ng mas malinaw na pagninilay para sa mga tanong na hindi tugma sa mga nakahandang sitwasyon. Kailangan nito ng teleponong may 6 GB na memory o higit pa at isang beses na download na mga ${gbSize} GB (mas mabuti sa Wi-Fi). Hindi lalabas sa teleponong ito ang iyong mga tanong.`,
        )}
      </p>

      {status.kind === "checking" && (
        <p className="text-muted-foreground">
          {t("Checking this phone…", "Sinusuri ang telepono…")}
        </p>
      )}

      {status.kind === "unavailable" && (
        <p className="text-muted-foreground">
          {status.why === "memory"
            ? t(
                `This phone has about ${gb(status.ramMB)} GB of memory, so the larger AI would be too slow or close the app. The small AI in Ask Scripture still works.`,
                `Mga ${gb(status.ramMB)} GB ang memory ng teleponong ito, kaya magiging masyadong mabagal ang mas malaking AI o maisasara nito ang app. Gumagana pa rin ang maliit na AI sa Magtanong.`,
              )
            : t(
                "This phone or app build cannot run the larger AI. The small AI in Ask Scripture still works.",
                "Hindi kaya ng teleponong ito o ng build na ito ang mas malaking AI. Gumagana pa rin ang maliit na AI sa Magtanong.",
              )}
        </p>
      )}

      {status.kind === "downloading" && (
        <div>
          <div
            className="h-2 overflow-hidden rounded-full bg-secondary"
            role="progressbar"
            aria-valuenow={Math.round((status.loaded / status.total) * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${Math.min(100, (status.loaded / status.total) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[0.95rem] text-muted-foreground">
              {status.checking
                ? t("Checking the file…", "Sinusuri ang file…")
                : `${mb(status.loaded)} / ${mb(status.total)} MB`}
            </span>
            {!status.checking && (
              <Btn variant="ghost" onClick={() => void cancelNativeAiDownload()} className="px-3">
                <X className="size-4" aria-hidden /> {t("Pause", "I-pause")}
              </Btn>
            )}
          </div>
        </div>
      )}

      {(status.kind === "none" || status.kind === "error") && (
        <>
          {status.kind === "error" && <p className="mb-2 text-rubric">{status.message}</p>}
          <Btn variant="outline" onClick={() => void downloadNativeAi()}>
            <Download className="size-5" aria-hidden />
            {status.kind === "none" && status.partBytes > 0
              ? t(
                  `Continue the download (${mb(status.partBytes)} MB done)`,
                  `Ituloy ang download (${mb(status.partBytes)} MB na)`,
                )
              : t(
                  `Download the larger AI (${gbSize} GB)`,
                  `I-download ang mas malaking AI (${gbSize} GB)`,
                )}
          </Btn>
        </>
      )}

      {status.kind === "ready" && (
        <>
          <List>
            <Switch
              label={t("Use the larger AI", "Gamitin ang mas malaking AI")}
              detail={t(
                "For reflections in Ask Scripture. Off: the small AI is used.",
                "Para sa mga pagninilay sa Magtanong. Naka-off: ang maliit na AI ang gagamitin.",
              )}
              checked={prefs.enabled}
              onChange={setNativeAiEnabled}
            />
          </List>
          <Btn variant="outline" className="mt-3" onClick={() => void removeNativeAi()}>
            <Trash2 className="size-5" aria-hidden />{" "}
            {t(
              `Remove the larger AI (${mb(status.bytes)} MB)`,
              `Alisin ang mas malaking AI (${mb(status.bytes)} MB)`,
            )}
          </Btn>
        </>
      )}
    </Section>
  );
}
