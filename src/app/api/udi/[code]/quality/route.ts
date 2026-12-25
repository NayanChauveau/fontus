import { isNetworkCode, normalizeNetworkCode } from "@/application/networkCode";
import { ensureApplication } from "@/composition/bootstrap";
import { enforceRateLimit } from "@/composition/http/enforceRateLimit";
import { handleRouteError } from "@/composition/http/handleRouteError";
import { toPublicQualityDto } from "@/composition/http/toPublicQualityDto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const networkCode = normalizeNetworkCode(code ?? "");

  if (!isNetworkCode(networkCode)) {
    return Response.json({ error: "INVALID_NETWORK_CODE" }, { status: 400 });
  }

  try {
    const refresh =
      new URL(_request.url).searchParams.get("refresh") === "1";
    // Only a request that goes to Hub’Eau counts: answers from the cache are free.
    const dto =
      await ensureApplication().getNetworkWaterQualityUseCase.execute(
        networkCode,
        {
          refresh,
          beforeRemoteFetch: () => enforceRateLimit(_request, "quality"),
        },
      );
    return Response.json(toPublicQualityDto(dto));
  } catch (error) {
    return handleRouteError(error, {
      scope: "analyses",
      event: "quality_unavailable",
      context: { networkCode },
    });
  }
}
