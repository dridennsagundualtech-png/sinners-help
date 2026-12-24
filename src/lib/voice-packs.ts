/**
 * The natural reading voices, downloaded once from this app's own release page (published by
 * .github/workflows/sinners-help-voices.yml), checked against their SHA-256 and kept in the
 * app's private files by NaturalVoicePlugin.java. Grace and Gabriel are two styles of one file.
 */
import { useSyncExternalStore } from "react";
import { t } from "./lang";
import { isNative } from "./native";
import type { NeuralVoice } from "./settings";
import { NaturalVoice, naturalVoices, prepareVoice, stopSpeaking, voicesChanged } from "./speech";

const RELEASE =
  "https://github.com/dridennsagundualtech-png/sinners-help/releases/download/voices-1";

export type PackId = "supertonic" | "alan";
export const VOICE_PACKS: Record<PackId, { voices: NeuralVoice[]; bytes: number; sha256: string }> =
  {
    supertonic: {
      voices: ["grace", "gabriel"],
      bytes: 123_880_656,
      sha256: "1c39ab5da74fb2d1e134d9be0378d4f0d173835b62a74211add9be1c63b8328e",
    },
    alan: {
      voices: ["alan"],
      bytes: 58_346_688,
      sha256: "fa8c7d5221a41670a67b55a02773353daf8fc5207296b06098046121767d1817",
    },
  };
export const packOf = (voice: NeuralVoice): PackId => (voice === "alan" ? "alan" : "supertonic");
export const packUrl = (pack: PackId) => `${RELEASE}/${pack}.zip`;

export type PackStatus =
  | { kind: "none" | "ready" }
  | { kind: "error"; message: string }
  | { kind: "downloading"; received: number; checking: boolean };
type State = Record<PackId, PackStatus>;

let state: State = { supertonic: { kind: "none" }, alan: { kind: "none" } };
const listeners = new Set<() => void>();
function set(pack: PackId, status: PackStatus) {
  state = { ...state, [pack]: status };
  listeners.forEach((l) => l());
}
export const useVoicePacks = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );

/** Looks at what is on the phone, without disturbing a download in progress. */
export async function checkPacks() {
  const have = await naturalVoices();
  for (const pack of Object.keys(VOICE_PACKS) as PackId[]) {
    const ready = have[VOICE_PACKS[pack].voices[0]!];
    const now = state[pack].kind;
    if (now !== "downloading" && (ready || now === "ready"))
      set(pack, { kind: ready ? "ready" : "none" });
  }
}

let cancelled = false;
/** Downloads a pack, continuing where an earlier try stopped. */
export async function downloadPack(pack: PackId, voice: NeuralVoice) {
  // One at a time: the phone keeps one place for "paused".
  if (!isNative() || Object.values(state).some((s) => s.kind === "downloading")) return;
  const { sha256 } = VOICE_PACKS[pack];
  cancelled = false;
  set(pack, { kind: "downloading", received: 0, checking: false });
  const sub = await NaturalVoice.addListener("pack", (d) => {
    if (d.pack === pack && !cancelled)
      set(pack, {
        kind: "downloading",
        received: d.received,
        checking: d.phase === "checking",
      });
  });
  try {
    await NaturalVoice.downloadPack({ pack, url: packUrl(pack), sha256 });
    voicesChanged();
    set(pack, { kind: "ready" });
    prepareVoice(voice);
  } catch {
    set(
      pack,
      cancelled
        ? { kind: "none" }
        : {
            kind: "error",
            message: t(
              "The download did not finish. Check your internet and try again; it continues where it stopped.",
              "Hindi natapos ang download. Tingnan ang iyong internet at subukang muli; itutuloy ito kung saan huminto.",
            ),
          },
    );
  } finally {
    void sub.remove();
  }
}
export function pausePack() {
  cancelled = true;
  void NaturalVoice.cancelPack();
}
export async function removePack(pack: PackId) {
  stopSpeaking();
  await NaturalVoice.removePack({ pack });
  voicesChanged();
  set(pack, { kind: "none" });
}
