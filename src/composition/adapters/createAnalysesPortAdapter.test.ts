import { describe, expect, it } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";
import { HubeauBusyError } from "@/shared/infrastructure/http/createHubeauLimiter";
import { createAnalysesPortAdapter } from "./createAnalysesPortAdapter";

const sample = {
  code: "s1",
  udiCode: "033001214",
  sampledAt: new Date("2026-06-18T11:40:00.000Z"),
  conclusion: "conforme",
  conformiteLimitesBact: "C",
  conformiteLimitesPc: "C",
  communeInsee: "33063",
  source: "hubeau",
  measurements: [
    {
      parameterCode: "1339",
      parameterLabel: "Nitrites",
      siseCode: "NO2",
      casCode: null,
      rawText: "<0,01",
      numericValue: 0.01,
      qualifier: "lt" as const,
      unit: "mg/L",
    },
  ],
};

describe("createAnalysesPortAdapter", () => {
  it("maps the latest sample and per-parameter snapshots", async () => {
    let received: { refresh?: boolean } | undefined;
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async execute(
          _networkCode: string,
          options?: { refresh?: boolean },
        ) {
          received = options;
          return {
            networkCode: "033001214",
            windowFrom: "2025-09-02",
            source: "cache",
            stale: true,
            fetchedAt: "2026-09-01T00:00:00.000Z",
            latestSample: sample,
            latestMeasurements: [
              { sampledAt: sample.sampledAt, measurement: sample.measurements[0]! },
            ],
            historySnapshots: [],
          };
        },
      } as never,
    });

    const dto = await adapter.getByNetworkCode("033001214", { refresh: true });
    expect(received).toEqual({ refresh: true });
    expect(dto.latestSample?.measurements[0]?.rawText).toBe("<0,01");
    expect(dto.latestMeasurements[0]?.sampledAt).toBe(
      "2026-06-18T11:40:00.000Z",
    );
    expect(dto.historyMeasurements).toEqual([]);
    expect(dto.parameterHistories).toEqual([]);
    expect(dto.stale).toBe(true);
    expect(dto.fetchedAt).toBe("2026-09-01T00:00:00.000Z");
  });

  it("reads the cache version through the module", async () => {
    const version = {
      fetchedAt: "2026-09-01T00:00:00.000Z",
      windowFrom: "2025-09-02",
      stale: false,
    };
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async cacheVersion(networkCode: string) {
          return networkCode === "033001214" ? version : null;
        },
      },
    } as never);

    expect(await adapter.cacheVersion("033001214")).toEqual(version);
    expect(await adapter.cacheVersion("013000577")).toBeNull();
  });

  it("returns a null sample when the module has none", async () => {
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async execute() {
          return {
            networkCode: "033001214",
            windowFrom: "2025-09-02",
            source: "cache",
            latestSample: null,
            latestMeasurements: [],
            historySnapshots: [],
          };
        },
      } as never,
    });

    expect((await adapter.getByNetworkCode("033001214")).latestSample).toBeNull();
  });

  it("wraps module failures", async () => {
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async execute() {
          throw new Error("down");
        },
      } as never,
    });

    await expect(adapter.getByNetworkCode("033001214")).rejects.toBeInstanceOf(
      ApplicationError,
    );
  });

  it("summarizes histories through the module helper", () => {
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: { async execute() { throw new Error("unused"); } },
    } as never);
    expect(adapter.summarizeHistories([])).toEqual([]);
  });

  it("lets an application error such as RATE_LIMITED through unchanged", async () => {
    const limited = new ApplicationError("RATE_LIMITED");
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async execute() {
          throw limited;
        },
      } as never,
    });

    await expect(adapter.getByNetworkCode("033001214")).rejects.toBe(limited);
  });

  it("turns a Hub’Eau limiter refusal into HUBEAU_BUSY with its retry delay", async () => {
    const adapter = createAnalysesPortAdapter({
      getNetworkAnalyses: {
        async execute() {
          throw new HubeauBusyError("budget_exhausted", 17);
        },
      } as never,
    });

    await expect(adapter.getByNetworkCode("033001214")).rejects.toMatchObject({
      code: "HUBEAU_BUSY",
      retryAfterSeconds: 17,
    });
  });
});
