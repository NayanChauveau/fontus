import type {
  PublicNetworkWaterQualityDto,
  QualityViewDto,
} from "@/application/dtos/PublicNetworkWaterQualityDto";
import { fetchJson } from "@/components/fetchJson";
import { decodeQualityPayload } from "@/presentation/mappers/decodeQualityPayload";

export function qualityUrl(networkCode: string, refresh = false) {
  const path = `/api/udi/${encodeURIComponent(networkCode)}/quality`;
  return refresh ? `${path}?refresh=1` : path;
}

export async function fetchNetworkQuality(
  networkCode: string,
  signal: AbortSignal | undefined,
  refresh = false,
): Promise<QualityViewDto> {
  return decodeQualityPayload(
    await fetchJson<PublicNetworkWaterQualityDto>(
      qualityUrl(networkCode, refresh),
      signal,
    ),
  );
}
