import { isNetworkCode, normalizeNetworkCode } from "@/application/networkCode";
import { ensureApplication } from "@/composition/bootstrap";
import { enforceRateLimit } from "@/composition/http/enforceRateLimit";
import { handleRouteError } from "@/composition/http/handleRouteError";
import { qualityCacheControl } from "@/composition/http/qualityCacheControl";
import {
  qualityResponse,
  qualityResponseMemo,
  qualityVersionKey,
  toQualityEntry,
} from "@/composition/http/qualityResponse";
import { toPublicQualityDto } from "@/composition/http/toPublicQualityDto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const networkCode = normalizeNetworkCode(code ?? "");

  if (!isNetworkCode(networkCode)) {
    return Response.json({ error: "INVALID_NETWORK_CODE" }, { status: 400 });
  }

  try {
    const refresh = new URL(request.url).searchParams.get("refresh") === "1";
    const useCase = ensureApplication().getNetworkWaterQualityUseCase;

    // While the Postgres snapshot is unchanged, the answer built from it is reused as is.
    if (!refresh) {
      const version = await useCase.cacheVersion(networkCode);
      const memoized =
        version &&
        qualityResponseMemo.get(networkCode, qualityVersionKey(version));
      if (version && memoized) {
        return qualityResponse(
          request,
          memoized,
          qualityCacheControl(version, new Date()),
        );
      }
    }

    // Only a request that goes to Hub’Eau counts: answers from the cache are free.
    const dto = await useCase.execute(networkCode, {
      refresh,
      beforeRemoteFetch: () => enforceRateLimit(request, "quality"),
    });
    const version = dto.fetchedAt
      ? qualityVersionKey({
          fetchedAt: dto.fetchedAt,
          windowFrom: dto.windowFrom,
          stale: dto.stale === true,
        })
      : "";
    const entry = toQualityEntry(toPublicQualityDto(dto), version);
    if (!refresh && dto.source === "cache" && dto.fetchedAt && !dto.degraded) {
      qualityResponseMemo.set(networkCode, entry);
    }
    const cacheControl = qualityCacheControl(
      {
        fetchedAt: dto.fetchedAt,
        stale: dto.stale,
        degraded: dto.degraded,
        refresh,
      },
      new Date(),
    );
    return qualityResponse(
      request,
      { body: entry.body, etag: cacheControl.includes("no-store") ? null : entry.etag },
      cacheControl,
    );
  } catch (error) {
    return handleRouteError(error, {
      scope: "analyses",
      event: "quality_unavailable",
      context: { networkCode },
    });
  }
}
