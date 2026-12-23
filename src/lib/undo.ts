/** Deleting from a stored list or record, with "Undo" for a few seconds. */
import { readLocal, writeLocal } from "./storage";
import { undoToast } from "./toast";

type Item = [id: string, value: unknown];
type Stored = unknown[] | Record<string, unknown>;

/** Items by their `id`, their own text (a list of verse keys) or their key in a record. */
const itemsOf = (v: Stored | null): Item[] =>
  Array.isArray(v)
    ? v.map((x) => [typeof x === "string" ? x : String((x as { id: unknown }).id), x])
    : Object.entries(v ?? {});

/**
 * Deletes the items `gone` names from the localStorage value `key`. Undo puts back only those, where
 * they were, so whatever changed in between stays as it is.
 */
export function deleteWithUndo(
  key: string,
  gone: (id: string) => boolean,
  text: string,
  onUndo?: () => void,
) {
  const stored = readLocal<Stored | null>(key, null);
  const list = Array.isArray(stored);
  const write = (items: Item[]) =>
    writeLocal(key, list ? items.map(([, v]) => v) : Object.fromEntries(items));
  const before = itemsOf(stored);
  const removed = before.map((item, at) => ({ item, at })).filter(({ item }) => gone(item[0]));
  if (!removed.length) return;
  write(before.filter(([id]) => !gone(id)));
  undoToast(text, () => {
    const now = itemsOf(readLocal<Stored | null>(key, null));
    for (const { item, at } of removed)
      if (!now.some(([id]) => id === item[0])) now.splice(Math.min(at, now.length), 0, item);
    write(now);
    onUndo?.();
  });
}
