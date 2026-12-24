/**
 * What the app asks of the phone itself (PhonePlugin.java). In a browser each has a web way of
 * doing it, or does nothing.
 */
import { useEffect, useState } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";

interface PhonePlugin {
  keepAwake(o: { on: boolean }): Promise<void>;
  saveFile(o: { name: string; text: string }): Promise<{ saved: boolean }>;
  shareFile(o: { name: string; text: string }): Promise<void>;
}
const Phone = registerPlugin<PhonePlugin>("Phone");
const native = () => Capacitor.isNativePlatform();

let lock: Promise<{ release(): Promise<void> }> | null = null;
/** Stops the screen from turning off by itself. */
export function keepAwake(on: boolean) {
  if (native()) {
    void Phone.keepAwake({ on }).catch(() => undefined);
    return;
  }
  void lock?.then((l) => l.release()).catch(() => undefined);
  lock = on && "wakeLock" in navigator ? navigator.wakeLock.request("screen") : null;
  lock?.catch(() => undefined);
}

/** Opens the phone's "save as" screen (a download in a browser). False when it was closed. */
export async function saveFile(name: string, text: string): Promise<boolean> {
  if (native()) return (await Phone.saveFile({ name, text })).saved;
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** Opens the phone's share screen with the file. Only in the Android app. */
export const shareFile = (name: string, text: string) => Phone.shareFile({ name, text });

/** "1.0.104" in the Android app, "" in a browser. */
export function useAppVersion() {
  const [version, setVersion] = useState("");
  useEffect(() => {
    if (!native()) return;
    void import("@capacitor/app")
      .then(({ App }) => App.getInfo())
      .then((i) => setVersion(i.version))
      .catch(() => undefined);
  }, []);
  return version;
}
