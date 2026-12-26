import { findHubeauBusy } from "@/shared/infrastructure/http/createHubeauLimiter";
import type { NetworkWaterQualityDto } from "@/application/dtos/NetworkWaterQualityDto";
import {
  ApplicationError,
  isApplicationError,
} from "@/application/errors/ApplicationError";
import type { AnalysesPort } from "@/application/ports/AnalysesPort";
import type { AnalysesModuleFacade } from "@/modules/analyses";
import { buildParameterHistories } from "../buildParameterHistories";
import type {
  AnalysisSample,
  ParameterSnapshot,
} from "@/modules/analyses/domain/Analysis";

export function createAnalysesPortAdapter(
  module: AnalysesModuleFacade,
): AnalysesPort {
  return {
    async getByNetworkCode(networkCode, options) {
      try {
        const result = await module.getNetworkAnalyses.execute(
          networkCode,
          options,
        );
        return {
          networkCode: result.networkCode,
          windowFrom: result.windowFrom,
          source: result.source,
          stale: result.stale,
          fetchedAt: result.fetchedAt,
          latestSample: result.latestSample
            ? toSampleDto(result.latestSample)
            : null,
          latestMeasurements: result.latestMeasurements.map(toMeasurementDto),
          historyMeasurements: result.historySnapshots.map(toMeasurementDto),
          parameterHistories: [],
        } satisfies NetworkWaterQualityDto;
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
        throw new ApplicationError("ANALYSES_UNAVAILABLE", error);
      }
    },

    cacheVersion(networkCode) {
      return module.getNetworkAnalyses.cacheVersion(networkCode);
    },

    summarizeHistories(measurements) {
      return buildParameterHistories(measurements);
    },
  };
}

function toSampleDto(sample: AnalysisSample): NetworkWaterQualityDto["latestSample"] {
  return {
    code: sample.code,
    sampledAt: sample.sampledAt.toISOString(),
    conclusion: sample.conclusion,
    conformiteLimitesBact: sample.conformiteLimitesBact,
    conformiteLimitesPc: sample.conformiteLimitesPc,
    source: sample.source,
    measurements: sample.measurements.map((measurement) =>
      toMeasurementDto({
        sampledAt: sample.sampledAt,
        measurement,
      }),
    ),
  };
}

function toMeasurementDto(
  snapshot: ParameterSnapshot,
): NonNullable<NetworkWaterQualityDto["latestSample"]>["measurements"][number] {
  const { measurement, sampledAt } = snapshot;
  return {
    parameterCode: measurement.parameterCode,
    parameterLabel: measurement.parameterLabel,
    siseCode: measurement.siseCode,
    casCode: measurement.casCode,
    rawText: measurement.rawText,
    numericValue: measurement.numericValue,
    qualifier: measurement.qualifier,
    unit: measurement.unit,
    sampledAt: sampledAt.toISOString(),
    resolution: null,
  };
}
