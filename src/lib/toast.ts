/**
 * Short messages at the bottom of the screen, and the "Undo" that follows a delete. The screen
 * part is <Toaster> (components/app-ui.tsx), mounted once in routes/__root.tsx.
 */
import { useLayoutEffect, type RefObject } from "react";
import { t } from "./lang";

export interface ToastMessage {
  text: string;
  action?: { label: string; run: () => void };
}

export function toast(text: string, action?: ToastMessage["action"]) {
  const detail: ToastMessage = action ? { text, action } : { text };
  window.dispatchEvent(new CustomEvent("sc-toast", { detail }));
}

/** "Note deleted · Undo": for anything one tap removes. `undo` puts it back. */
export const undoToast = (text: string, undo: () => void) =>
  toast(text, { label: t("Undo", "Ibalik"), run: undo });

/**
 * For a bar or panel fixed above the bottom of the screen: messages appear above it instead of on
 * top of its buttons (--bottom-bar in styles.css).
 */
export function useBottomBar(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const measure = () =>
      root.style.setProperty(
        "--bottom-bar",
        `${el.offsetHeight + (parseFloat(getComputedStyle(el).bottom) || 0)}px`,
      );
    measure();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty("--bottom-bar");
    };
  }, [ref]);
}
