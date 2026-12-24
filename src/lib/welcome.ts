/**
 * The first time the app is opened, index.html finds nothing saved, takes the phone's language and
 * theme, and marks "sc.welcome" as "open". The welcome screen shows until it is "done". People who
 * already had the app never see it.
 */
import { useLocal } from "./storage";

export const useWelcome = () => useLocal<"open" | "done">("sc.welcome", "done");
