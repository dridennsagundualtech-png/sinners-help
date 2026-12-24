import { useCallback, useRef, useSyncExternalStore } from "react";

/** Tiny localStorage store shared across components. All keys start with "sc.". */
const cache = new Map<string, { raw: string; val: unknown }>();
const listeners = new Set<() => void>();
let version = 0;
function changed() {
  version++;
  listeners.forEach((l) => l());
}

export function readLocal<T>(key: string, init: T): T {
  if (typeof window === "undefined") return init;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return init;
  }
  // Never cache `init`: each reader has its own for a key that isn't saved yet.
  if (raw === null) return init;
  const c = cache.get(key);
  if (c && c.raw === raw) return c.val as T;
  try {
    const val = JSON.parse(raw) as T;
    cache.set(key, { raw, val });
    return val;
  } catch {
    return init;
  }
}

export function writeLocal<T>(key: string, val: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    /* storage full or blocked */
  }
  changed();
}

export function removeLocal(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* storage blocked */
  }
  changed();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Draws the component again whenever anything saved changes. */
export const useAnyLocal = () =>
  useSyncExternalStore(
    subscribe,
    () => version,
    () => 0,
  );

export function useLocal<T>(key: string, init: T) {
  const initRef = useRef(init);
  const value = useSyncExternalStore(
    subscribe,
    () => readLocal(key, initRef.current),
    () => initRef.current,
  );
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const prev = readLocal(key, initRef.current);
      const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      writeLocal(key, v);
    },
    [key],
  );
  return [value, set] as const;
}
