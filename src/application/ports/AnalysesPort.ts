import type {
  MeasurementDto,
  NetworkQualityCacheVersionDto,
  NetworkWaterQualityDto,
  ParameterHistoryDto,
} from "../dtos/NetworkWaterQualityDto";

export type AnalysesLookupOptions = {
  refresh?: boolean;
  /** The caller's quota, awaited only when the lookup goes to Hub’Eau. */
  beforeRemoteFetch?: () => Promise<void>;
};

export type AnalysesPort = {
  getByNetworkCode(
    networkCode: string,
    options?: AnalysesLookupOptions,
  ): Promise<NetworkWaterQualityDto>;
  /** The version of the cached snapshot, without reading it; null without one. */
  cacheVersion(
    networkCode: string,
  ): Promise<NetworkQualityCacheVersionDto | null>;
  summarizeHistories(measurements: MeasurementDto[]): ParameterHistoryDto[];
};
