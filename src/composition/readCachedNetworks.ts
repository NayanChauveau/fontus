import "server-only";
import type { ListDistributionNetworksResultDto } from "@/application/dtos/DistributionNetworkDto";
import { ensureApplication } from "@/composition/bootstrap";

// A city page waits this long at most for its networks; past it the browser fetches them.
const SERVER_RENDER_BUDGET_MS = 500;

class CacheOnly extends Error {}

/**
 * The commune's distribution networks from the Postgres cache only, for server rendering: never
 * a Hub’Eau call at render time (a cache miss throws before it), and null on a miss, a database
 * error or a slow answer. The page then renders as before and the browser fetches the list.
 */
export async function readCachedNetworks(
  citycode: string,
  { timeoutMs = SERVER_RENDER_BUDGET_MS }: { timeoutMs?: number } = {},
): Promise<ListDistributionNetworksResultDto | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const read = (async () => {
    try {
      return await ensureApplication().listDistributionNetworksUseCase.execute(citycode, {
        beforeRemoteFetch: () => Promise.reject(new CacheOnly()),
      });
    } catch {
      return null;
    }
  })();
  try {
    return await Promise.race([read, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
