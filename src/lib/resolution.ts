/**
 * The one resolution made at the night examination ("sc.resolution"). It is for the next day
 * only: Today shows it that evening and the day after, then it is over.
 */
import { dateKey } from "./liturgy";
import { addDays } from "./now";
import { useLocal } from "./storage";

export interface Resolution {
  /** The day it was made. */
  date: string;
  text: string;
}

export const useResolution = () => useLocal<Resolution | null>("sc.resolution", null);

/** The resolution to keep on `today`: made today, or last night. */
export function resolutionFor(r: Resolution | null, today: Date): Resolution | null {
  if (!r?.text) return null;
  return r.date === dateKey(today) || r.date === dateKey(addDays(today, -1)) ? r : null;
}
