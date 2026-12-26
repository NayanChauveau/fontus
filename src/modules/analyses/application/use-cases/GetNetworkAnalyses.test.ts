import { describe, expect, it } from "vitest";
import type { AnalysisSample } from "../../domain/Analysis";
import type { AnalysesCachePort } from "../ports/AnalysesCachePort";
import type {
  ResultatsDisGatewayPort,
  ResultatsDisPage,
} from "../ports/ResultatsDisGatewayPort";
import { GetNetworkAnalyses } from "./GetNetworkAnalyses";

const NOW = new Date("2026-09-02T08:00:00.000Z");
const PAULIN = "033001214";

const latest: AnalysisSample = {
  code: "03300277847",
  udiCode: PAULIN,
  sampledAt: new Date("2026-06-18T11:40:00.000Z"),
  conclusion: "Eau d'alimentation conforme.",
  conformiteLimitesBact: "C",
  conformiteLimitesPc: "C",
  communeInsee: "33063",
  source: "hubeau",
  measurements: [
    {
      parameterCode: "1339",
      parameterLabel: "Nitrites (en NO2)",
      rawText: "<0,01",
      numericValue: 0.01,
      qualifier: "lt",
      unit: "mg/L",
    },
  ],
};

describe("GetNetworkAnalyses", () => {
  it("returns the cached latest sample without calling Hub’Eau", async () => {
    let fetched = false;
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {
        fetched = true;
      }),
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [latest],
            fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
            windowFrom: "2025-09-02",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);

    expect(fetched).toBe(false);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(false);
    expect(result.latestSample?.measurements[0]?.rawText).toBe("<0,01");
    expect(result.latestSample?.measurements[0]?.numericValue).toBe(0.01);
    expect(result.latestSample?.measurements[0]?.qualifier).toBe("lt");
    expect(result.historySnapshots).toEqual([]);
  });

  it("extracts a nitrates history from the cached window", async () => {
    const older: AnalysisSample = {
      ...latest,
      code: "s-old",
      sampledAt: new Date("2026-01-10T10:00:00.000Z"),
      measurements: [
        {
          parameterCode: "1340",
          parameterLabel: "Nitrates",
          rawText: "8",
          numericValue: 8,
          qualifier: "eq",
          unit: "mg/L",
        },
      ],
    };
    const newer: AnalysisSample = {
      ...latest,
      measurements: [
        ...latest.measurements,
        {
          parameterCode: "1340",
          parameterLabel: "Nitrates",
          rawText: "12",
          numericValue: 12,
          qualifier: "eq",
          unit: "mg/L",
        },
      ],
    };
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [newer, older],
            fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
            windowFrom: "2025-09-02",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    expect(result.historySnapshots.map((row) => row.measurement.numericValue)).toEqual([
      8, 12,
    ]);
  });

  it("keeps PFAS-20 companions from the same sample", async () => {
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [
              {
                ...latest,
                measurements: [
                  {
                    parameterCode: "8847",
                    parameterLabel: "Somme PFAS-20",
                    rawText: "<SEUIL",
                    numericValue: null,
                    qualifier: "lt",
                    unit: "µg/L",
                  },
                  {
                    parameterCode: "5347",
                    parameterLabel: "PFOA",
                    rawText: "<0,001",
                    numericValue: 0.001,
                    qualifier: "lt",
                    unit: "µg/L",
                  },
                ],
              },
            ],
            fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
            windowFrom: "2025-09-02",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    expect(result.historySnapshots.map((row) => row.measurement.parameterCode)).toEqual([
      "8847",
      "5347",
    ]);
  });

  it("picks the longest window under the hard cap then persists the latest sample", async () => {
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const pages: string[] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count(_networkCode, dateMin) {
          if (dateMin <= "2023-09-02") {
            return 37113;
          }
          if (dateMin <= "2024-09-02") {
            return 22211;
          }
          if (dateMin <= "2025-03-02") {
            return 16576;
          }
          if (dateMin <= "2025-09-02") {
            return 8099;
          }
          return 4000;
        },
        async listPage(networkCode, dateMin) {
          pages.push(`${networkCode}:${dateMin}`);
          return {
            count: 8099,
            next: null,
            samples: [latest],
          };
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);

    expect(pages).toEqual(["033001214:2025-03-02"]);
    expect(result.source).toBe("remote");
    expect(result.windowFrom).toBe("2025-03-02");
    expect(result.latestSample?.conclusion).toBe(
      "Eau d'alimentation conforme.",
    );
    expect(written[0]?.networkCode).toBe(PAULIN);
    expect(written[0]?.samples).toHaveLength(1);
  });

  it("merges measurements of the same sample across pages", async () => {
    const older: AnalysisSample = {
      ...latest,
      code: "older",
      sampledAt: new Date("2026-01-01T00:00:00.000Z"),
      measurements: [
        {
          parameterCode: "1340",
          parameterLabel: "Nitrates (en NO3)",
          rawText: "12,3",
          numericValue: 12.3,
          qualifier: "eq",
          unit: "mg/L",
        },
      ],
    };
    const page2: AnalysisSample = {
      ...latest,
      measurements: [
        {
          parameterCode: "1383",
          parameterLabel: "Sodium",
          rawText: "8,4",
          numericValue: 8.4,
          qualifier: "eq",
          unit: "mg/L",
        },
      ],
    };

    let page = 0;
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 2;
        },
        async listPage(): Promise<ResultatsDisPage> {
          page += 1;
          if (page === 1) {
            return { count: 2, next: "https://hubeau.example/page/2", samples: [latest, older] };
          }
          return { count: 2, next: null, samples: [page2] };
        },
      },
      memoryCache(),
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    const codes = result.latestSample?.measurements.map(
      (measurement) => measurement.parameterCode,
    );

    expect(result.latestSample?.code).toBe(latest.code);
    expect(codes).toEqual(["1339", "1383"]);
    expect(
      result.latestMeasurements.map((row) => row.measurement.parameterCode).sort(),
    ).toEqual(["1339", "1340", "1383"]);
  });

  it("refetches when the cache is stale or unreadable and ignores a write failure", async () => {
    const reported: string[] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          return { count: 1, next: null, samples: [latest] };
        },
      },
      {
        async read() {
          throw new Error("db");
        },
        async readVersion() {
          return null;
        },
        async write() {
          throw new Error("db");
        },
      },
      () => NOW,
      {
        report(event) {
          reported.push(event.event);
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(result.source).toBe("remote");
    expect(result.latestSample?.code).toBe(latest.code);
    expect(reported).toEqual([
      "cache_read_failed",
      "cache_read_failed",
      "cache_write_failed",
      "hubeau_fetch",
    ]);
  });

  it("serves a stale cache immediately without calling Hub’Eau", async () => {
    let fetched = false;
    const reported: string[] = [];
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {
        fetched = true;
      }),
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [latest],
            fetchedAt: new Date("2020-01-01T00:00:00.000Z"),
            windowFrom: "2019-01-01",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
      {
        report(event) {
          reported.push(event.event);
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(fetched).toBe(false);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(true);
    expect(result.latestSample?.code).toBe(latest.code);
    expect(reported).toEqual(["cache_stale"]);
  });

  it("refetches a stale cache when refresh is requested", async () => {
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          return { count: 1, next: null, samples: [latest] };
        },
      },
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [latest],
            fetchedAt: new Date("2020-01-01T00:00:00.000Z"),
            windowFrom: "2019-01-01",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN, { refresh: true });
    expect(result.source).toBe("remote");
    expect(result.stale).toBe(false);
  });

  it("serves a fresh cache when refresh is requested", async () => {
    let fetched = false;
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {
        fetched = true;
      }),
      {
        async read() {
          return {
            networkCode: PAULIN,
            samples: [latest],
            fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
            windowFrom: "2025-09-02",
          };
        },
        async readVersion() {
          return null;
        },
        async write() {},
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN, { refresh: true });
    expect(fetched).toBe(false);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(false);
  });

  it("uses the system clock by default and skips a duplicate measurement on merge", async () => {
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          return {
            count: 1,
            next: null,
            samples: [
              latest,
              {
                ...latest,
                measurements: [
                  latest.measurements[0]!,
                  {
                    parameterCode: "1383",
                    parameterLabel: "Sodium",
                    rawText: "8,4",
                    numericValue: 8.4,
                    qualifier: "eq",
                    unit: "mg/L",
                  },
                ],
              },
            ],
          };
        },
      },
      memoryCache(),
    );

    const result = await useCase.execute(PAULIN);
    expect(result.latestSample?.measurements).toHaveLength(2);
  });

  it("shares one Hub’Eau crawl across concurrent calls", async () => {
    let pages = 0;
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          pages += 1;
          return { count: 1, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );

    const [first, second] = await Promise.all([
      useCase.execute(PAULIN),
      useCase.execute(PAULIN),
    ]);

    expect(first.latestSample?.code).toBe(latest.code);
    expect(second.latestSample?.code).toBe(latest.code);
    expect(pages).toBe(1);
  });

  it("calls the quota only when the request goes to Hub’Eau", async () => {
    let quota = 0;
    const beforeRemoteFetch = async () => {
      quota += 1;
    };
    const cachedAt = (fetchedAt: string) => ({
      async read() {
        return {
          networkCode: PAULIN,
          samples: [latest],
          fetchedAt: new Date(fetchedAt),
          windowFrom: "2025-09-02",
        };
      },
      async readVersion() {
        return null;
      },
      async write() {},
    });
    const noFetch = trackingGateway(() => {
      throw new Error("Hub’Eau must not be called");
    });

    const fresh = new GetNetworkAnalyses(
      noFetch,
      cachedAt("2026-09-01T00:00:00.000Z"),
      () => NOW,
    );
    await fresh.execute(PAULIN, { beforeRemoteFetch });
    await fresh.execute(PAULIN, { refresh: true, beforeRemoteFetch });
    const stale = new GetNetworkAnalyses(
      noFetch,
      cachedAt("2020-01-01T00:00:00.000Z"),
      () => NOW,
    );
    await stale.execute(PAULIN, { beforeRemoteFetch });
    expect(quota).toBe(0);

    let pages = 0;
    const remote = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          pages += 1;
          return { count: 1, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );
    expect((await remote.execute(PAULIN, { beforeRemoteFetch })).source).toBe(
      "remote",
    );
    expect(quota).toBe(1);
    expect(pages).toBe(1);
  });

  it("fetches nothing when the quota refuses the request", async () => {
    let fetched = false;
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {
        fetched = true;
      }),
      memoryCache(),
      () => NOW,
    );
    const refused = new Error("RATE_LIMITED");

    await expect(
      useCase.execute(PAULIN, {
        async beforeRemoteFetch() {
          throw refused;
        },
      }),
    ).rejects.toBe(refused);
    expect(fetched).toBe(false);
  });

  it("does not count a request that joins a crawl already running", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let crawling: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      crawling = resolve;
    });
    let pages = 0;
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          pages += 1;
          crawling();
          await gate;
          return { count: 1, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );
    let quota = 0;
    const beforeRemoteFetch = async () => {
      quota += 1;
    };

    const first = useCase.execute(PAULIN, { beforeRemoteFetch });
    await started;
    const second = useCase.execute(PAULIN, { beforeRemoteFetch });
    release();

    expect((await second).latestSample?.code).toBe(latest.code);
    expect((await first).latestSample?.code).toBe(latest.code);
    expect(quota).toBe(1);
    expect(pages).toBe(1);
  });

  it("joins a crawl that started while its quota was being checked", async () => {
    let pages = 0;
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          pages += 1;
          await new Promise((resolve) => setTimeout(resolve, 20));
          return { count: 1, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );
    let quota = 0;
    const beforeRemoteFetch = async () => {
      quota += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    const [first, second] = await Promise.all([
      useCase.execute(PAULIN, { beforeRemoteFetch }),
      useCase.execute(PAULIN, { beforeRemoteFetch }),
    ]);

    expect(first.latestSample?.code).toBe(latest.code);
    expect(second.latestSample?.code).toBe(latest.code);
    expect(quota).toBe(2);
    expect(pages).toBe(1);
  });

  it("keeps a shorter window when a longer count fails", async () => {
    const pages: string[] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count(_networkCode, dateMin) {
          if (dateMin <= "2025-09-02") {
            throw new Error("timeout");
          }
          return 4000;
        },
        async listPage(networkCode, dateMin) {
          pages.push(`${networkCode}:${dateMin}`);
          return { count: 4000, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    expect(result.windowFrom).toBe("2026-03-02");
    expect(pages).toEqual(["033001214:2026-03-02"]);
  });

  it("returns the first page when a later Hub’Eau page fails", async () => {
    let page = 0;
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const events: Array<{ event: string; context?: Record<string, unknown> }> = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 2;
        },
        async listPage(): Promise<ResultatsDisPage> {
          page += 1;
          if (page === 1) {
            return {
              count: 2,
              next: "https://hubeau.example/page/2",
              samples: [latest],
            };
          }
          throw new Error("timeout");
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
      {
        report(event) {
          events.push(event);
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(result.latestSample?.code).toBe(latest.code);
    expect(written).toEqual([]);
    expect(events.find((event) => event.event === "hubeau_page_failed")?.context).toEqual({
      networkCode: PAULIN,
      pagesFetched: 1,
    });
  });

  it("still fetches six months when every count fails, and rethrows an empty crawl", async () => {
    const ok = new GetNetworkAnalyses(
      {
        async count() {
          throw new Error("timeout");
        },
        async listPage() {
          return { count: 0, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );
    expect((await ok.execute(PAULIN)).windowFrom).toBe("2026-03-02");

    const empty = new GetNetworkAnalyses(
      {
        async count() {
          return 1;
        },
        async listPage() {
          throw new Error("down");
        },
      },
      memoryCache(),
      () => NOW,
    );
    await expect(empty.execute(PAULIN)).rejects.toThrow("down");
  });

  it("caches an empty complete crawl, dated now", async () => {
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 0;
        },
        async listPage() {
          return { count: 0, next: null, samples: [] };
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    expect(result.latestSample).toBeNull();
    expect(written).toEqual([
      { networkCode: PAULIN, samples: [], windowFrom: "2023-09-02", fetchedAt: NOW },
    ]);
    // Never kept by a browser or CDN: the empty snapshot only spares Hub’Eau for an hour.
    expect(result.fetchedAt).toBeNull();
  });

  it("serves a cached empty snapshot for an hour, then crawls again", async () => {
    let calls = 0;
    const gateway = trackingGateway(() => {
      calls += 1;
    });
    const emptyCache = (fetchedAt: Date): AnalysesCachePort => ({
      async read(networkCode) {
        return { networkCode, samples: [], fetchedAt, windowFrom: "2023-09-02" };
      },
      async readVersion() {
        return null;
      },
      async write() {},
    });

    const fresh = new GetNetworkAnalyses(
      gateway,
      emptyCache(new Date(NOW.getTime() - 59 * 60 * 1000)),
      () => NOW,
    );
    const served = await fresh.execute(PAULIN);
    expect(served).toMatchObject({ source: "cache", stale: false, fetchedAt: null, latestSample: null });
    expect(calls).toBe(0);

    const expired = new GetNetworkAnalyses(
      gateway,
      emptyCache(new Date(NOW.getTime() - 61 * 60 * 1000)),
      () => NOW,
    );
    expect((await expired.execute(PAULIN)).source).toBe("remote");
    expect(calls).toBeGreaterThan(0);
  });

  it("retries a failed count once and keeps the longer window when the retry answers", async () => {
    const counted: string[] = [];
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count(_networkCode, dateMin) {
          counted.push(dateMin);
          if (dateMin === "2025-09-02" && counted.filter((d) => d === dateMin).length === 1) {
            throw new Error("timeout");
          }
          return 4000;
        },
        async listPage() {
          return { count: 4000, next: null, samples: [latest] };
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
    );

    const result = await useCase.execute(PAULIN);
    expect(counted.filter((d) => d === "2025-09-02")).toHaveLength(2);
    expect(result.windowFrom).toBe("2023-09-02");
    expect(written.map((input) => input.windowFrom)).toEqual(["2023-09-02"]);
    expect(result.fetchedAt).toBe(NOW.toISOString());
  });

  it("serves but never caches a window shortened by a count that failed twice", async () => {
    const counted: string[] = [];
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const events: string[] = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count(_networkCode, dateMin) {
          counted.push(dateMin);
          if (dateMin <= "2025-09-02") {
            throw new Error("timeout");
          }
          return 4000;
        },
        async listPage() {
          return { count: 4000, next: null, samples: [latest] };
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
      {
        report(event) {
          events.push(event.event);
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(counted).toEqual(["2026-03-02", "2025-09-02", "2025-09-02"]);
    expect(result.windowFrom).toBe("2026-03-02");
    expect(result.latestSample?.code).toBe(latest.code);
    expect(result.fetchedAt).toBeNull();
    expect(written).toEqual([]);
    expect(events).toContain("hubeau_count_failed");
  });

  it("persists a crawl that stops at the page cap and flags it truncated", async () => {
    // Hub’Eau can announce far more rows than one network has (count ≈ 2
    // million seen on 26/12/2026) and keep offering a next page: the crawl
    // stops at 20 pages, and what it got is cached so the next visit does
    // not crawl again.
    let pages = 0;
    const written: Parameters<AnalysesCachePort["write"]>[0][] = [];
    const events: Array<{ event: string; context?: Record<string, unknown> }> = [];
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 2_065_295;
        },
        async listPage() {
          pages += 1;
          return {
            count: 2_065_295,
            next: `https://hubeau.eaufrance.fr/page/${pages + 1}`,
            samples: pages === 1 ? [latest] : [],
          };
        },
      },
      {
        async read() {
          return null;
        },
        async readVersion() {
          return null;
        },
        async write(input) {
          written.push(input);
        },
      },
      () => NOW,
      {
        report(event) {
          events.push(event);
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(pages).toBe(20);
    expect(result.latestSample?.code).toBe(latest.code);
    expect(written).toHaveLength(1);
    expect(written[0]?.samples.map((sample) => sample.code)).toEqual([latest.code]);
    expect(events.find((event) => event.event === "hubeau_fetch")?.context).toMatchObject({
      networkCode: PAULIN,
      complete: false,
      truncated: true,
    });
  });

  it("uses Hub’Eau when no DIS importer is configured above the cap", async () => {
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 25_000;
        },
        async listPage() {
          return { count: 25_000, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
    );

    expect((await useCase.execute(PAULIN)).source).toBe("remote");
  });

  it("imports DIS files when Hub’Eau exceeds the hard cap", async () => {
    let listed = false;
    const imported: AnalysisSample = {
      ...latest,
      source: "dis",
    };
    const useCase = new GetNetworkAnalyses(
      {
        async count() {
          return 25_000;
        },
        async listPage() {
          listed = true;
          return { count: 25_000, next: null, samples: [] };
        },
      },
      memoryCache(),
      () => NOW,
      { report() {} },
      {
        async listByNetwork() {
          return [imported];
        },
      },
    );

    const result = await useCase.execute(PAULIN);
    expect(result.source).toBe("import");
    expect(result.latestSample?.source).toBe("dis");
    expect(listed).toBe(false);
  });

  it("falls back to Hub’Eau when the DIS import is empty or fails", async () => {
    const reported: string[] = [];
    const emptyImport = new GetNetworkAnalyses(
      {
        async count() {
          return 25_000;
        },
        async listPage() {
          return { count: 25_000, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
      { report() {} },
      {
        async listByNetwork() {
          return [];
        },
      },
    );
    expect((await emptyImport.execute(PAULIN)).source).toBe("remote");

    const failingImport = new GetNetworkAnalyses(
      {
        async count() {
          return 25_000;
        },
        async listPage() {
          return { count: 25_000, next: null, samples: [latest] };
        },
      },
      memoryCache(),
      () => NOW,
      {
        report(event) {
          reported.push(event.event);
        },
      },
      {
        async listByNetwork() {
          throw new Error("zip missing");
        },
      },
    );
    expect((await failingImport.execute(PAULIN)).source).toBe("remote");
    expect(reported).toEqual(["dis_import_failed", "hubeau_fetch"]);
  });
});

describe("GetNetworkAnalyses cache version", () => {
  const cachedAt = new Date("2026-09-01T00:00:00.000Z");

  function cacheWith(
    read: AnalysesCachePort["read"],
    readVersion: AnalysesCachePort["readVersion"],
    write: AnalysesCachePort["write"] = async () => {},
  ): AnalysesCachePort {
    return { read, readVersion, write };
  }

  it("tells when the cached analyses were fetched", async () => {
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      cacheWith(
        async () => ({
          networkCode: PAULIN,
          samples: [latest],
          fetchedAt: cachedAt,
          windowFrom: "2025-09-02",
        }),
        async () => null,
      ),
      () => NOW,
    );

    expect((await useCase.execute(PAULIN)).fetchedAt).toBe(
      "2026-09-01T00:00:00.000Z",
    );
  });

  it("dates a persisted crawl now, and leaves an unpersisted one undated", async () => {
    const gateway: ResultatsDisGatewayPort = {
      async count() {
        return 10;
      },
      async listPage() {
        return { count: 10, next: null, samples: [latest] };
      },
    };
    const persisted = new GetNetworkAnalyses(
      gateway,
      cacheWith(async () => null, async () => null),
      () => NOW,
    );
    expect((await persisted.execute(PAULIN)).fetchedAt).toBe(NOW.toISOString());

    const failing = new GetNetworkAnalyses(
      gateway,
      cacheWith(
        async () => null,
        async () => null,
        async () => {
          throw new Error("disk full");
        },
      ),
      () => NOW,
    );
    expect((await failing.execute(PAULIN)).fetchedAt).toBeNull();
  });

  it("reads the cache version without reading the samples", async () => {
    let samplesRead = false;
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      cacheWith(
        async () => {
          samplesRead = true;
          return null;
        },
        async () => ({ fetchedAt: cachedAt, windowFrom: "2025-09-02" }),
      ),
      () => NOW,
    );

    expect(await useCase.cacheVersion(PAULIN)).toEqual({
      fetchedAt: "2026-09-01T00:00:00.000Z",
      windowFrom: "2025-09-02",
      stale: false,
    });
    expect(samplesRead).toBe(false);
  });

  it("marks an old cache version stale and answers null without one", async () => {
    const old = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      cacheWith(
        async () => null,
        async () => ({
          fetchedAt: new Date("2026-08-01T00:00:00.000Z"),
          windowFrom: "2025-08-01",
        }),
      ),
      () => NOW,
    );
    expect((await old.cacheVersion(PAULIN))?.stale).toBe(true);

    const none = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      cacheWith(async () => null, async () => null),
      () => NOW,
    );
    expect(await none.cacheVersion(PAULIN)).toBeNull();
  });

  it("reports an unreadable cache version and answers null", async () => {
    const reported: string[] = [];
    const useCase = new GetNetworkAnalyses(
      trackingGateway(() => {}),
      cacheWith(
        async () => null,
        async () => {
          throw new Error("db down");
        },
      ),
      () => NOW,
      {
        report(event) {
          reported.push(event.event);
        },
      },
    );

    expect(await useCase.cacheVersion(PAULIN)).toBeNull();
    expect(reported).toEqual(["cache_version_failed"]);
  });
});

function trackingGateway(onCall: () => void): ResultatsDisGatewayPort {
  return {
    async count() {
      onCall();
      return 0;
    },
    async listPage() {
      onCall();
      return { count: 0, next: null, samples: [] };
    },
  };
}

function memoryCache(): AnalysesCachePort {
  return {
    async read() {
      return null;
    },
    async readVersion() {
      return null;
    },
    async write() {},
  };
}
