import type {
  MeasurementDto,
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
  summarizeHistories(measurements: MeasurementDto[]): ParameterHistoryDto[];
};
