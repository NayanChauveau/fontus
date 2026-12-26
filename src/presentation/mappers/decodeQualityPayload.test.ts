import { describe, expect, it } from "vitest";
import type { ComparisonDto } from "@/application/dtos/NetworkWaterQualityDto";
import { decodeQualityPayload } from "./decodeQualityPayload";

const legal: ComparisonDto = {
  status: "compliant",
  kind: "legal_limit",
  binding: true,
  thresholdLabel: "50 mg/L",
  citation: "Arrêté du 11 janvier 2007",
  sourceUrl: "https://www.legifrance.gouv.fr/",
};

describe("decodeQualityPayload", () => {
  it("puts each comparison back on its measurement", () => {
    const decoded = decodeQualityPayload({
      networkCode: "033001214",
      windowFrom: "2025-09-02",
      source: "cache",
      latestSample: null,
      comparisonTable: [legal],
      latestMeasurements: [
        {
          parameterCode: "1340",
          parameterLabel: "Nitrates",
          rawText: "8",
          numericValue: 8,
          qualifier: "eq",
          unit: "mg/L",
          resolution: null,
          comparisons: { fr: 0, eu: 0, ch: null, us: null, who: null, strict: 7 },
        },
        {
          parameterCode: "1339",
          parameterLabel: "Nitrites",
          rawText: "<0,01",
          numericValue: 0.01,
          qualifier: "lt",
          unit: "mg/L",
          resolution: null,
        },
      ],
      parameterHistories: [],
    });

    expect(decoded.latestMeasurements[0]?.comparisons).toEqual({
      fr: legal,
      eu: legal,
      ch: null,
      us: null,
      who: null,
      strict: null,
    });
    expect(decoded.latestMeasurements[1]).not.toHaveProperty("comparisons");
    expect(decoded).not.toHaveProperty("comparisonTable");
  });

  it("keeps comparisons a payload already carries inline", () => {
    const decoded = decodeQualityPayload({
      networkCode: "033001214",
      windowFrom: "2025-09-02",
      source: "cache",
      latestSample: null,
      latestMeasurements: [
        {
          parameterCode: "1340",
          parameterLabel: "Nitrates",
          rawText: "8",
          numericValue: 8,
          qualifier: "eq",
          unit: "mg/L",
          resolution: null,
          comparisons: { fr: legal, eu: null, ch: null, us: null, who: null, strict: null },
        },
      ],
    } as never);

    expect(decoded.latestMeasurements[0]?.comparisons?.fr).toEqual(legal);
  });
});
