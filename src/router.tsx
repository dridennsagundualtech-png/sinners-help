import { QueryClient } from "@tanstack/react-query";
import { createHashHistory, createRouter } from "@tanstack/react-router";
import { trackPages } from "./lib/back";
import { routeTree } from "./routeTree.gen";

// Hash URLs (#/rosary) work from the phone's local files without a web server.
export const getRouter = () => {
  const history = createHashHistory();
  trackPages(history);
  return createRouter({
    routeTree,
    history,
    context: { queryClient: new QueryClient() },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });
};
