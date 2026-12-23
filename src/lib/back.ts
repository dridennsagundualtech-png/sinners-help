/**
 * Going back. Two things the router does not know:
 * - what the phone's Back button (or Escape) should close before it leaves the page: the verse
 *   panel, an open chapter list, a search;
 * - which pages came before this one, so a back link can really go back, to the same place with the
 *   same search, instead of opening its page anew.
 */
import { useRouter, type RouterHistory } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { t } from "./lang";

const layers: { close: () => void }[] = [];

/** While `open`, Back and Escape run `close` instead of leaving. The last one opened closes first. */
export function useBackCloses(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => latest.current() };
    layers.push(layer);
    return () => void layers.splice(layers.indexOf(layer), 1);
  }, [open]);
}

/** Closes what was opened last; false when there is nothing to close. */
export function closeTopLayer(): boolean {
  const layer = layers[layers.length - 1];
  layer?.close();
  return !!layer;
}

/** The pages opened so far ("/bible?book=JHN&ch=3"), by their step in the browser's history. */
let pages: string[] = [];
const stepOf = (history: RouterHistory) => history.location.state.__TSR_index ?? 0;

/** Called once for the app's history (router.tsx). */
export function trackPages(history: RouterHistory) {
  pages = [];
  const note = () => {
    pages[stepOf(history)] = history.location.pathname + history.location.search;
  };
  note();
  return history.subscribe(note);
}

export const pathOf = (page: string) => page.split("?")[0]!;

/**
 * The page this one was opened from, and how many steps back it is. Pages for which `same` holds
 * are skipped (by default the same screen with other contents, like another day of the Mass).
 */
export function pageBefore(
  history: RouterHistory,
  same: (page: string) => boolean = (p) => pathOf(p) === history.location.pathname,
): { page: string; steps: number } | null {
  const at = stepOf(history);
  for (let steps = 1; steps <= at; steps++) {
    const page = pages[at - steps];
    if (page === undefined) return null;
    if (!same(page)) return { page, steps };
  }
  return null;
}

/**
 * A back link: to the page this one was opened from, or to its parent `to` when it was opened from
 * outside the app (the widget, a reminder). `label` names the parent; it says "Back" when the link
 * leads somewhere else.
 */
export function useBackTo(
  to: string | undefined,
  label: string,
  same?: (page: string) => boolean,
): { label: string; go: () => void } {
  const router = useRouter();
  const from = pageBefore(router.history, same);
  return {
    label: !from || !to || pathOf(from.page) === to ? label : t("Back", "Bumalik"),
    go: () => {
      const before = pageBefore(router.history, same);
      if (before) router.history.go(-before.steps);
      else void router.navigate({ to: to ?? "/" });
    },
  };
}
