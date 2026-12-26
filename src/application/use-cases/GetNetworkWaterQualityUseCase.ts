import type {
  NetworkQualityCacheVersionDto,
  NetworkWaterQualityDto,
} from "../dtos/NetworkWaterQualityDto";
import { isNetworkCode, normalizeNetworkCode } from "../networkCode";
import type { ApplicationPorts } from "../ports/ApplicationPorts";
import type { AnalysesLookupOptions } from "../ports/AnalysesPort";

export class GetNetworkWaterQualityUseCase {
  constructor(private readonly ports: ApplicationPorts) {}

  /** The version of the cached snapshot `execute` would read; null without one. */
  async cacheVersion(
    networkCode: string,
  ): Promise<NetworkQualityCacheVersionDto | null> {
    if (!isNetworkCode(networkCode)) {
      return null;
    }
    return this.ports.analyses.cacheVersion(normalizeNetworkCode(networkCode));
  }

  async execute(
    networkCode: string,
    options?: AnalysesLookupOptions,
  ): Promise<NetworkWaterQualityDto> {
    if (!isNetworkCode(networkCode)) {
      return {
        networkCode: "",
        windowFrom: "",
        source: "cache",
        latestSample: null,
        latestMeasurements: [],
        parameterHistories: [],
      };
    }

    const dto = await this.ports.analyses.getByNetworkCode(
      normalizeNetworkCode(networkCode),
      options,
    );
    const historyMeasurements = dto.historyMeasurements ?? [];

    try {
      const resolved = await this.ports.parameters.resolve(
        dto.latestMeasurements,
      );
      try {
        return await this.withHistories(
          {
            ...dto,
            latestMeasurements: await this.ports.comparison.compare(resolved),
            parameterHistories: [],
          },
          historyMeasurements,
        );
      } catch (error) {
        this.ports.observability.report({
          level: "error",
          scope: "comparison",
          event: "compare_failed",
          cause: error,
          context: { networkCode: dto.networkCode },
        });
        return this.withHistories(
          {
            ...dto,
            latestMeasurements: resolved,
            parameterHistories: [],
            comparisonFailed: true,
            degraded: true,
          },
          historyMeasurements,
        );
      }
    } catch (error) {
      this.ports.observability.report({
        level: "error",
        scope: "parameters",
        event: "resolve_failed",
        cause: error,
        context: { networkCode: dto.networkCode },
      });
      return {
        ...dto,
        parameterHistories: dto.parameterHistories ?? [],
        degraded: true,
      };
    }
  }

  private async withHistories(
    dto: NetworkWaterQualityDto,
    historyMeasurements: NetworkWaterQualityDto["latestMeasurements"],
  ): Promise<NetworkWaterQualityDto> {
    if (historyMeasurements.length === 0) {
      return { ...dto, parameterHistories: [] };
    }

    try {
      const resolved = await this.ports.parameters.resolve(historyMeasurements);
      try {
        const compared = await this.ports.comparison.compare(resolved);
        return {
          ...dto,
          parameterHistories: this.ports.analyses.summarizeHistories(compared),
        };
      } catch (error) {
        this.ports.observability.report({
          level: "error",
          scope: "comparison",
          event: "history_compare_failed",
          cause: error,
          context: { networkCode: dto.networkCode },
        });
        return {
          ...dto,
          parameterHistories: this.ports.analyses.summarizeHistories(resolved),
          degraded: true,
        };
      }
    } catch (error) {
      this.ports.observability.report({
        level: "error",
        scope: "parameters",
        event: "history_resolve_failed",
        cause: error,
        context: { networkCode: dto.networkCode },
      });
      return { ...dto, parameterHistories: [], degraded: true };
    }
  }
}
