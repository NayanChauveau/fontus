import { isInseeCitycode } from "@/application/citycode";
import { ensureApplication } from "@/composition/bootstrap";
import { enforceRateLimit } from "@/composition/http/enforceRateLimit";
import { handleRouteError } from "@/composition/http/handleRouteError";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const citycode = new URL(request.url).searchParams.get("citycode") ?? "";

  if (!isInseeCitycode(citycode)) {
    return Response.json({ error: "INVALID_CITYCODE" }, { status: 400 });
  }

  try {
    const refresh =
      new URL(request.url).searchParams.get("refresh") === "1";
    // Only a request that goes to Hub’Eau counts: answers from the cache are free.
    const dto =
      await ensureApplication().listDistributionNetworksUseCase.execute(
        citycode,
        {
          refresh,
          beforeRemoteFetch: () => enforceRateLimit(request, "networks"),
        },
      );
    return Response.json(dto);
  } catch (error) {
    return handleRouteError(error, {
      scope: "network",
      event: "networks_unavailable",
      context: { citycode },
    });
  }
}
