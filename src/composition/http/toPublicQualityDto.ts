import type {
  ComparisonDto,
  MeasurementComparisonsDto,
  MeasurementDto,
  NetworkWaterQualityDto,
} from "@/application/dtos/NetworkWaterQualityDto";
import type {
  ComparisonRefsDto,
  HistoryPointDto,
  PublicNetworkWaterQualityDto,
  WireMeasurementDto,
} from "@/application/dtos/PublicNetworkWaterQualityDto";

const NORMS = ["fr", "eu", "ch", "us", "who", "strict"] as const satisfies readonly (
  keyof MeasurementComparisonsDto
)[];

/**
 * The HTTP payload: what the page displays, and nothing else. Server-only fields and raw
 * measurements stay out, history points keep what the chart reads, and each distinct
 * comparison (its citation and source are long, and most measurements share a few) is sent
 * once in `comparisonTable`. decodeQualityPayload undoes the last step on the client.
 */
export function toPublicQualityDto(
  dto: NetworkWaterQualityDto,
): PublicNetworkWaterQualityDto {
  const table = new ComparisonTable();
  const sample = dto.latestSample;
  return {
    networkCode: dto.networkCode,
    windowFrom: dto.windowFrom,
    source: dto.source,
    stale: dto.stale,
    latestSample: sample
      ? {
          code: sample.code,
          sampledAt: sample.sampledAt,
          conclusion: sample.conclusion,
          conformiteLimitesBact: sample.conformiteLimitesBact,
          conformiteLimitesPc: sample.conformiteLimitesPc,
          source: sample.source,
        }
      : null,
    latestMeasurements: dto.latestMeasurements.map((measurement) =>
      toWireMeasurement(measurement, table),
    ),
    comparisonTable: table.entries,
    parameterHistories: (dto.parameterHistories ?? []).map((history) => ({
      ...history,
      points: history.points.map(toHistoryPoint),
    })),
    comparisonFailed: dto.comparisonFailed,
  };
}

function toWireMeasurement(
  measurement: MeasurementDto,
  table: ComparisonTable,
): WireMeasurementDto {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- left out of the payload
  const { comparisons, siseCode, casCode, ...rest } = measurement;
  if (!comparisons) {
    return rest;
  }
  const refs = {} as ComparisonRefsDto;
  for (const norm of NORMS) {
    refs[norm] = table.ref(comparisons[norm]);
  }
  return { ...rest, comparisons: refs };
}

function toHistoryPoint(point: MeasurementDto): HistoryPointDto {
  return {
    rawText: point.rawText,
    numericValue: point.numericValue,
    qualifier: point.qualifier,
    unit: point.unit,
    sampledAt: point.sampledAt,
    resolution: point.resolution
      ? {
          canonicalUnit: point.resolution.canonicalUnit,
          canonicalNumericValue: point.resolution.canonicalNumericValue,
          conversion: point.resolution.conversion,
        }
      : null,
  };
}

class ComparisonTable {
  readonly entries: ComparisonDto[] = [];
  private readonly indexes = new Map<string, number>();

  ref(comparison: ComparisonDto | null): number | null {
    if (!comparison) {
      return null;
    }
    const key = JSON.stringify([
      comparison.status,
      comparison.kind,
      comparison.binding,
      comparison.thresholdLabel,
      comparison.citation,
      comparison.sourceUrl,
    ]);
    const known = this.indexes.get(key);
    if (known !== undefined) {
      return known;
    }
    this.indexes.set(key, this.entries.length);
    this.entries.push(comparison);
    return this.entries.length - 1;
  }
}
