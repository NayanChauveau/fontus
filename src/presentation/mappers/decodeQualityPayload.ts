import type {
  ComparisonDto,
  MeasurementComparisonsDto,
  MeasurementDto,
} from "@/application/dtos/NetworkWaterQualityDto";
import type {
  PublicNetworkWaterQualityDto,
  QualityViewDto,
  WireMeasurementDto,
} from "@/application/dtos/PublicNetworkWaterQualityDto";

/**
 * Puts back on each measurement the comparisons the payload sends once (toPublicQualityDto).
 * A comparison already inline (a full server answer) is kept as is.
 */
export function decodeQualityPayload(
  payload: PublicNetworkWaterQualityDto,
): QualityViewDto {
  const { comparisonTable, latestMeasurements, ...rest } = payload as Omit<
    PublicNetworkWaterQualityDto,
    "comparisonTable"
  > & { comparisonTable?: ComparisonDto[] };
  const table = comparisonTable ?? [];
  return {
    ...rest,
    latestMeasurements: latestMeasurements.map((measurement) =>
      decodeMeasurement(measurement, table),
    ),
  };
}

function decodeMeasurement(
  measurement: WireMeasurementDto,
  table: readonly ComparisonDto[],
): MeasurementDto {
  const { comparisons, ...rest } = measurement;
  if (!comparisons) {
    return rest;
  }
  const at = (ref: number | ComparisonDto | null): ComparisonDto | null =>
    typeof ref === "number" ? (table[ref] ?? null) : ref;
  const decoded: MeasurementComparisonsDto = {
    fr: at(comparisons.fr),
    eu: at(comparisons.eu),
    ch: at(comparisons.ch),
    us: at(comparisons.us),
    who: at(comparisons.who),
    strict: at(comparisons.strict),
  };
  return { ...rest, comparisons: decoded };
}
