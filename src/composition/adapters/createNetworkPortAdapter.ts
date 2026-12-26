import { findHubeauBusy } from "@/shared/infrastructure/http/createHubeauLimiter";
import type { ListDistributionNetworksResultDto } from "@/application/dtos/DistributionNetworkDto";
import {
  ApplicationError,
  isApplicationError,
} from "@/application/errors/ApplicationError";
import type { NetworkPort } from "@/application/ports/NetworkPort";
import type { NetworkModuleFacade } from "@/modules/network";

export function createNetworkPortAdapter(
  module: NetworkModuleFacade,
): NetworkPort {
  return {
    async listByCitycode(citycode, options) {
      try {
        const result = await module.listNetworksForCommune.execute(
          citycode,
          options,
        );
        const dto: ListDistributionNetworksResultDto = {
          citycode: result.commune.citycode || citycode,
          city: result.commune.city,
          year: result.commune.year,
          confidence: result.confidence,
          networks: result.commune.networks,
          hiddenNonResidentialCount: result.commune.hiddenNonResidentialCount,
          selectedNetworkCode: null,
          source: result.source,
          stale: result.stale,
        };
        return dto;
      } catch (error) {
        // RATE_LIMITED from beforeRemoteFetch must stay a 429, not a 503.
        if (isApplicationError(error)) {
          throw error;
        }
        const busy = findHubeauBusy(error);
        if (busy) {
          throw new ApplicationError("HUBEAU_BUSY", error, {
            retryAfterSeconds: busy.retryAfterSeconds,
          });
        }
        throw new ApplicationError("NETWORKS_UNAVAILABLE", error);
      }
    },
  };
}
