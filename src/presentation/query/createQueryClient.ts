import { QueryClient } from "@tanstack/react-query";
import { isHubeauBusy } from "@/components/fetchJson";
import { QUERY_CACHE_GC_MS, QUERY_CACHE_STALE_MS } from "./queryKeys";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_CACHE_STALE_MS,
        gcTime: QUERY_CACHE_GC_MS,
        refetchOnWindowFocus: false,
        // Retrying at once while the server refuses to call Hub’Eau only adds to the load.
        retry: (failureCount, error) => failureCount < 1 && !isHubeauBusy(error),
      },
    },
  });
}
