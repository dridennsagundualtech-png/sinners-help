import { Download, Trash2 } from "@/components/icons";
import { Btn, ConfirmBtn } from "@/components/app-ui";
import { Downloaded, Progress } from "@/components/ask-scripture-settings";
import { t } from "@/lib/lang";
import type { NeuralVoice } from "@/lib/settings";
import {
  VOICE_PACKS,
  downloadPack,
  packOf,
  pausePack,
  removePack,
  useVoicePacks,
} from "@/lib/voice-packs";

const mb = (n: number) => Math.round(n / (1024 * 1024));

/** The download of the voice chosen in Settings: its size, progress, and removing it. */
export function VoiceDownload({ voice }: { voice: NeuralVoice }) {
  const packs = useVoicePacks();
  const pack = packOf(voice);
  const status = packs[pack];
  const size = mb(VOICE_PACKS[pack].bytes);
  const other = Object.values(packs).some((s) => s !== status && s.kind === "downloading");
  const name = pack === "alan" ? "Alan" : t("Grace and Gabriel", "Grace at Gabriel");

  if (status.kind === "ready")
    return (
      <div className="mb-2">
        <Downloaded />
        <ConfirmBtn
          className="mt-2"
          ask={t(
            `Remove ${name}? Using them again would need the whole download.`,
            `Alisin ang ${name}? Kakailanganin ang buong download para magamit muli.`,
          )}
          yes={t("Remove", "Alisin")}
          onConfirm={() => void removePack(pack)}
        >
          <Trash2 className="size-5" aria-hidden />{" "}
          {t(`Remove ${name} (${size} MB)`, `Alisin ang ${name} (${size} MB)`)}
        </ConfirmBtn>
      </div>
    );
  return (
    <div className="mb-2 rounded-xl border p-4">
      <p>
        {pack === "alan"
          ? t(
              `Alan is a one-time download of ${size} MB.`,
              `Isang beses na download na ${size} MB si Alan.`,
            )
          : t(
              `Grace and Gabriel come together in a one-time download of ${size} MB.`,
              `Magkasama sina Grace at Gabriel sa isang beses na download na ${size} MB.`,
            )}{" "}
        {t(
          "After that, no internet is needed. Until then, your phone's voice reads.",
          "Pagkatapos nito, hindi na kailangan ng internet. Habang wala pa, boses ng telepono ang babasa.",
        )}
      </p>
      {status.kind === "downloading" ? (
        <Progress
          loaded={status.received}
          total={VOICE_PACKS[pack].bytes}
          label={
            status.checking
              ? t("Checking the file…", "Sinusuri ang file…")
              : `${mb(status.received)} / ${size} MB`
          }
          onCancel={status.checking ? undefined : pausePack}
          cancelLabel={t("Pause", "I-pause")}
        />
      ) : (
        <>
          {status.kind === "error" && (
            <p role="alert" className="mt-2 text-rubric">
              {status.message}
            </p>
          )}
          <Btn
            className="mt-3 w-full"
            disabled={other}
            onClick={() => void downloadPack(pack, voice)}
          >
            <Download className="size-5" aria-hidden />{" "}
            {t(`Download (${size} MB)`, `I-download (${size} MB)`)}
          </Btn>
        </>
      )}
    </div>
  );
}
