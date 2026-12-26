import { describe, expect, it, vi } from "vitest";
import { fetchNetworkQuality, qualityUrl } from "./fetchNetworkQuality";

describe("fetchNetworkQuality", () => {
  it("builds the quality URL with an optional refresh flag", () => {
    expect(qualityUrl("033001214")).toBe("/api/udi/033001214/quality");
    expect(qualityUrl("033001214", true)).toBe(
      "/api/udi/033001214/quality?refresh=1",
    );
  });

  it("fetches the quality payload", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        networkCode: "033001214",
        windowFrom: "2025-09-02",
        source: "cache",
        latestSample: null,
        comparisonTable: [
          {
            status: "no_threshold",
            kind: null,
            binding: false,
            thresholdLabel: null,
            citation: null,
            sourceUrl: null,
          },
        ],
        latestMeasurements: [
          {
            parameterCode: "1340",
            parameterLabel: "Nitrates",
            rawText: "8",
            numericValue: 8,
            qualifier: "eq",
            unit: "mg/L",
            resolution: null,
            comparisons: { fr: 0, eu: 0, ch: 0, us: 0, who: 0, strict: null },
          },
        ],
        parameterHistories: [],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    const payload = await fetchNetworkQuality("033001214", signal, true);

    expect(payload.networkCode).toBe("033001214");
    expect(payload.latestMeasurements[0]?.comparisons?.fr?.status).toBe(
      "no_threshold",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/udi/033001214/quality?refresh=1",
      { signal },
    );
    vi.unstubAllGlobals();
  });
});
