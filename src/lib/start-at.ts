/**
 * Where a page starts: at its target (a verse) when it is opened, and where it was left when you
 * come back to it. The router can only do this for content that is there on the first render, and
 * it scrolls every newly opened page to the top after drawing it, so both are done here once the
 * content is `ready`.
 */
import { useElementScrollRestoration, useRouter } from "@tanstack/react-router";
import { useLayoutEffect } from "react";

export function useStartAt(ready: boolean, page: string, target?: () => Element | null) {
  const router = useRouter();
  const left = useElementScrollRestoration({ getElement: () => window })?.scrollY;
  useLayoutEffect(() => {
    if (!ready) return;
    const place = () => {
      if (left !== undefined) window.scrollTo(0, left);
      else target?.()?.scrollIntoView({ block: "center" });
    };
    place();
    return router.subscribe("onRendered", place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, page]);
}
