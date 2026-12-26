import { describe, expect, it } from "vitest";
import type {
  ComparisonDto,
  MeasurementDto,
  NetworkWaterQualityDto,
} from "@/application/dtos/NetworkWaterQualityDto";
import { decodeQualityPayload } from "@/presentation/mappers/decodeQualityPayload";
import { mapNetworkWaterQualityDto } from "@/presentation/mappers/mapNetworkWaterQualityDto";
import e2ePayload from "../../../tests/e2e/fixtures/udi-quality.json";
import fixture from "../../test/networkQualityFull.json";
import { toPublicQualityDto } from "./toPublicQualityDto";

const legal: ComparisonDto = {
  status: "compliant",
  kind: "legal_limit",
  binding: true,
  thresholdLabel: "50 mg/L",
  citation: "Arrêté du 11 janvier 2007, annexe I",
  sourceUrl: "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000465574",
};
const none: ComparisonDto = {
  status: "no_threshold",
  kind: null,
  binding: false,
  thresholdLabel: null,
  citation: null,
  sourceUrl: null,
};

const nitrates: MeasurementDto = {
  parameterCode: "1340",
  parameterLabel: "Nitrates (en NO3)",
  siseCode: "NO3",
  casCode: "14797-55-8",
  rawText: "8",
  numericValue: 8,
  qualifier: "eq",
  unit: "mg/L",
  sampledAt: "2026-06-18T11:40:00.000Z",
  resolution: {
    canonicalId: "nitrates",
    canonicalName: "Nitrates",
    category: "nutrients",
    displayPriority: 20,
    canonicalUnit: "mg/L",
    canonicalNumericValue: 8,
    conversion: "identity",
  },
  comparisons: { fr: legal, eu: legal, ch: none, us: none, who: none, strict: null },
};

const dto: NetworkWaterQualityDto = {
  networkCode: "033001214",
  windowFrom: "2025-09-02",
  source: "cache",
  stale: true,
  fetchedAt: "2026-09-01T00:00:00.000Z",
  degraded: false,
  latestSample: {
    code: "s1",
    sampledAt: "2026-06-18T11:40:00.000Z",
    conclusion: "conforme",
    conformiteLimitesBact: "C",
    conformiteLimitesPc: "C",
    source: "hubeau",
    measurements: [nitrates],
  },
  latestMeasurements: [
    nitrates,
    { ...nitrates, parameterCode: "1339", comparisons: undefined },
  ],
  historyMeasurements: [nitrates],
  parameterHistories: [
    {
      canonicalId: "nitrates",
      canonicalName: "Nitrates",
      unit: "mg/L",
      points: [nitrates],
      min: 8,
      max: 8,
      median: 8,
      count: 1,
      trend: "insufficient",
      warnings: [],
    },
  ],
};

describe("toPublicQualityDto", () => {
  it("leaves server-only fields and raw measurements out of the HTTP payload", () => {
    const publicDto = toPublicQualityDto(dto);

    expect(publicDto).not.toHaveProperty("historyMeasurements");
    expect(publicDto).not.toHaveProperty("fetchedAt");
    expect(publicDto).not.toHaveProperty("degraded");
    expect(publicDto.latestSample).not.toHaveProperty("measurements");
    expect(publicDto.latestSample?.conclusion).toBe("conforme");
    expect(publicDto.stale).toBe(true);
    expect(publicDto.latestMeasurements[0]).not.toHaveProperty("siseCode");
    expect(publicDto.latestMeasurements[0]).not.toHaveProperty("casCode");
  });

  it("sends each distinct comparison once and points to it", () => {
    const publicDto = toPublicQualityDto(dto);

    expect(publicDto.comparisonTable).toEqual([legal, none]);
    expect(publicDto.latestMeasurements[0]?.comparisons).toEqual({
      fr: 0,
      eu: 0,
      ch: 1,
      us: 1,
      who: 1,
      strict: null,
    });
    expect(publicDto.latestMeasurements[1]).not.toHaveProperty("comparisons");
  });

  it("keeps only what the chart and its labels read from a history point", () => {
    const [point] = toPublicQualityDto(dto).parameterHistories[0]!.points;

    expect(point).toEqual({
      rawText: "8",
      numericValue: 8,
      qualifier: "eq",
      unit: "mg/L",
      sampledAt: "2026-06-18T11:40:00.000Z",
      resolution: {
        canonicalUnit: "mg/L",
        canonicalNumericValue: 8,
        conversion: "identity",
      },
    });
  });

  it("is what the browser tests serve for the full answer", () => {
    expect(
      JSON.parse(
        JSON.stringify(toPublicQualityDto(fixture as unknown as NetworkWaterQualityDto)),
      ),
    ).toEqual(e2ePayload);
  });

  it("decodes to a page identical to the one built from the full answer", () => {
    const full = fixture as unknown as NetworkWaterQualityDto;
    const wire = JSON.parse(JSON.stringify(toPublicQualityDto(full)));

    expect(mapNetworkWaterQualityDto(decodeQualityPayload(wire))).toEqual(
      mapNetworkWaterQualityDto(full),
    );
    expect(mapNetworkWaterQualityDto(decodeQualityPayload(
      JSON.parse(JSON.stringify(toPublicQualityDto(dto))),
    ))).toEqual(mapNetworkWaterQualityDto(dto));
  });
});
