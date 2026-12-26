import type {
  AnalysisSampleDto,
  ComparisonDto,
  MeasurementComparisonsDto,
  MeasurementDto,
  MeasurementResolutionDto,
  NetworkWaterQualityDto,
  ParameterHistoryDto,
} from "./NetworkWaterQualityDto";

/** What the chart and its labels read from a history point. */
export type HistoryPointDto = Pick<
  MeasurementDto,
  "rawText" | "numericValue" | "qualifier" | "unit" | "sampledAt"
> & {
  resolution: Pick<
    MeasurementResolutionDto,
    "canonicalUnit" | "canonicalNumericValue" | "conversion"
  > | null;
};

export type QualityHistoryDto = Omit<ParameterHistoryDto, "points"> & {
  points: HistoryPointDto[];
};

/** The answer as the page reads it, once decoded (a full server answer fits it too). */
export type QualityViewDto = Pick<
  NetworkWaterQualityDto,
  | "networkCode"
  | "windowFrom"
  | "source"
  | "stale"
  | "comparisonFailed"
  | "latestMeasurements"
> & {
  latestSample: Omit<AnalysisSampleDto, "measurements"> | null;
  parameterHistories?: QualityHistoryDto[];
};

/** On the wire a measurement points into `comparisonTable` instead of repeating comparisons. */
export type ComparisonRefsDto = Record<keyof MeasurementComparisonsDto, number | null>;

export type WireMeasurementDto = Omit<
  MeasurementDto,
  "comparisons" | "siseCode" | "casCode"
> & {
  comparisons?: ComparisonRefsDto;
};

/** The JSON body of GET /api/udi/:code/quality. */
export type PublicNetworkWaterQualityDto = Omit<
  QualityViewDto,
  "latestMeasurements" | "parameterHistories"
> & {
  latestMeasurements: WireMeasurementDto[];
  /** Each distinct comparison once: most measurements share the same few. */
  comparisonTable: ComparisonDto[];
  parameterHistories: QualityHistoryDto[];
};
