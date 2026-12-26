import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const execute = vi.fn();
const cacheVersion = vi.fn();
const reportError = vi.fn();
const consumeRateLimit =
  vi.fn<
    (input: { key: string; limit: number; windowMs: number }) => Promise<boolean>
  >();

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({
    getNetworkWaterQualityUseCase: { execute, cacheVersion },
    reportError,
    reportWarning: vi.fn(),
    consumeRateLimit,
  }),
}));

describe("GET /api/udi/:code/quality", () => {
  beforeEach(() => {
    execute.mockReset();
    cacheVersion.mockReset();
    cacheVersion.mockResolvedValue(null);
    reportError.mockReset();
    consumeRateLimit.mockReset();
    consumeRateLimit.mockResolvedValue(true);
  });

  it("rejects an invalid network code", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/udi/bad/quality"), {
      params: Promise.resolve({ code: "bad" }),
    });
    expect(response.status).toBe(400);

    const missing = await GET(
      new Request("http://localhost/api/udi/undefined/quality"),
      { params: Promise.resolve({ code: undefined as unknown as string }) },
    );
    expect(missing.status).toBe(400);
  });

  it("returns quality", async () => {
    execute.mockResolvedValueOnce({ latestMeasurements: [] });
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/udi/033001214/quality"),
      { params: Promise.resolve({ code: "033001214" }) },
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith("033001214", {
      refresh: false,
      beforeRemoteFetch: expect.any(Function),
    });
  });

  it("asks the use case to refresh when requested", async () => {
    execute.mockResolvedValueOnce({ latestMeasurements: [] });
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/udi/033001214/quality?refresh=1"),
      { params: Promise.resolve({ code: "033001214" }) },
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith("033001214", {
      refresh: true,
      beforeRemoteFetch: expect.any(Function),
    });
  });

  it("maps application errors to 503", async () => {
    execute.mockRejectedValueOnce(
      new ApplicationError("ANALYSES_UNAVAILABLE", new Error("timeout")),
    );
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/udi/033001214/quality"),
      { params: Promise.resolve({ code: "033001214" }) },
    );
    expect(response.status).toBe(503);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "quality_unavailable",
        code: "ANALYSES_UNAVAILABLE",
      }),
    );
  });

  it("returns 500 for unexpected errors", async () => {
    execute.mockRejectedValueOnce(new Error("boom"));
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/udi/033001214/quality"),
      { params: Promise.resolve({ code: "033001214" }) },
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "UNEXPECTED" });
  });

  describe("caching", () => {
    const NOW = new Date("2026-09-02T08:00:00.000Z");
    const FETCHED_AT = "2026-09-02T07:00:00.000Z";

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function cached(overrides: Record<string, unknown> = {}) {
      return {
        networkCode: "",
        windowFrom: "2025-09-02",
        source: "cache",
        stale: false,
        fetchedAt: FETCHED_AT,
        latestSample: null,
        latestMeasurements: [],
        parameterHistories: [],
        ...overrides,
      };
    }

    function version(overrides: Record<string, unknown> = {}) {
      return {
        fetchedAt: FETCHED_AT,
        windowFrom: "2025-09-02",
        stale: false,
        ...overrides,
      };
    }

    async function get(code: string, init: RequestInit = {}, query = "") {
      const { GET } = await import("./route");
      return GET(
        new Request(`http://localhost/api/udi/${code}/quality${query}`, init),
        { params: Promise.resolve({ code }) },
      );
    }

    it("lets browsers and shared caches keep a fresh cached answer", async () => {
      execute.mockResolvedValue(cached({ networkCode: "035000001" }));
      const response = await get("035000001");

      expect(response.headers.get("cache-control")).toBe(
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600",
      );
      expect(response.headers.get("etag")).toMatch(/^W\/"[\w-]+"$/);
      expect(response.headers.get("content-type")).toBe("application/json");
      expect((await response.json()).networkCode).toBe("035000001");
    });

    it("serves the answer already built while the Postgres cache is unchanged", async () => {
      execute.mockResolvedValue(cached({ networkCode: "035000002" }));
      const first = await get("035000002");
      cacheVersion.mockResolvedValue(version());
      const second = await get("035000002");

      expect(execute).toHaveBeenCalledTimes(1);
      expect(cacheVersion).toHaveBeenLastCalledWith("035000002");
      expect(await second.text()).toBe(await first.text());
      expect(second.headers.get("etag")).toBe(first.headers.get("etag"));
      expect(second.headers.get("cache-control")).toBe(
        first.headers.get("cache-control"),
      );
    });

    it("builds the answer again once the Postgres cache changes", async () => {
      execute.mockResolvedValue(cached({ networkCode: "035000003" }));
      await get("035000003");
      cacheVersion.mockResolvedValue(
        version({ fetchedAt: "2026-09-02T07:30:00.000Z" }),
      );
      execute.mockResolvedValue(
        cached({ networkCode: "035000003", fetchedAt: "2026-09-02T07:30:00.000Z" }),
      );
      await get("035000003");
      cacheVersion.mockResolvedValue(
        version({ fetchedAt: "2026-09-02T07:30:00.000Z", stale: true }),
      );
      await get("035000003");

      expect(execute).toHaveBeenCalledTimes(3);
    });

    it("answers 304 to a browser that already holds this answer", async () => {
      execute.mockResolvedValue(cached({ networkCode: "035000004" }));
      const first = await get("035000004");
      const etag = first.headers.get("etag")!;
      cacheVersion.mockResolvedValue(version());

      const revalidated = await get("035000004", {
        headers: { "if-none-match": `"other", ${etag}` },
      });
      expect(revalidated.status).toBe(304);
      expect(await revalidated.text()).toBe("");
      expect(revalidated.headers.get("etag")).toBe(etag);
      expect(revalidated.headers.get("cache-control")).toBe(
        first.headers.get("cache-control"),
      );

      const strongForm = await get("035000004", {
        headers: { "if-none-match": etag.replace(/^W\//, "") },
      });
      expect(strongForm.status).toBe(304);

      const changed = await get("035000004", {
        headers: { "if-none-match": 'W/"old"' },
      });
      expect(changed.status).toBe(200);
    });

    it("has a stale answer revalidated every time", async () => {
      execute.mockResolvedValue(
        cached({
          networkCode: "035000005",
          stale: true,
          fetchedAt: "2026-08-01T00:00:00.000Z",
        }),
      );
      const response = await get("035000005");
      expect(response.headers.get("cache-control")).toBe("public, no-cache");
    });

    it("keeps no copy of a refresh, and builds it from the use case", async () => {
      execute.mockResolvedValue(cached({ networkCode: "035000006" }));
      await get("035000006");
      cacheVersion.mockResolvedValue(version());

      const refreshed = await get("035000006", {}, "?refresh=1");
      expect(refreshed.headers.get("cache-control")).toBe("private, no-store");
      expect(refreshed.headers.get("etag")).toBeNull();
      expect(execute).toHaveBeenCalledTimes(2);
    });

    it("never keeps a fallback answer, in memory or in a cache", async () => {
      execute.mockResolvedValue(
        cached({ networkCode: "035000007", degraded: true, comparisonFailed: true }),
      );
      const first = await get("035000007");
      cacheVersion.mockResolvedValue(version());
      await get("035000007");

      expect(first.headers.get("cache-control")).toBe("no-store");
      expect(execute).toHaveBeenCalledTimes(2);
      expect(await first.json()).not.toHaveProperty("degraded");
    });

    it("does not keep an answer fetched from Hub’Eau in memory", async () => {
      execute.mockResolvedValue(
        cached({ networkCode: "035000008", source: "remote" }),
      );
      await get("035000008");
      cacheVersion.mockResolvedValue(version());
      await get("035000008");

      expect(execute).toHaveBeenCalledTimes(2);
    });
  });

  describe("quota on Hub’Eau calls", () => {
    // A fixed window per key, like the Postgres limiter in production.
    function memoryLimiter() {
      const counts = new Map<string, number>();
      consumeRateLimit.mockImplementation(async ({ key, limit }) => {
        const used = (counts.get(key) ?? 0) + 1;
        counts.set(key, used);
        return used <= limit;
      });
      return counts;
    }

    // Stands in for the use case: a cache miss awaits the quota, a hit does not.
    function serve(source: "cache" | "remote") {
      execute.mockImplementation(
        async (
          _code: string,
          options: { beforeRemoteFetch?: () => Promise<void> },
        ) => {
          if (source === "remote") {
            await options.beforeRemoteFetch?.();
          }
          return { latestMeasurements: [], source };
        },
      );
    }

    async function get(headers: Record<string, string>) {
      const { GET } = await import("./route");
      return GET(
        new Request("http://localhost/api/udi/033001214/quality", { headers }),
        { params: Promise.resolve({ code: "033001214" }) },
      );
    }

    it("does not count answers served from the cache", async () => {
      const counts = memoryLimiter();
      serve("cache");
      for (let index = 0; index < 50; index += 1) {
        expect((await get({ "x-real-ip": "203.0.113.7" })).status).toBe(200);
      }
      expect(consumeRateLimit).not.toHaveBeenCalled();
      expect(counts.size).toBe(0);
    });

    it("counts each Hub’Eau call and answers the 21st in a minute with 429", async () => {
      const counts = memoryLimiter();
      serve("remote");
      for (let index = 0; index < 20; index += 1) {
        expect((await get({ "x-real-ip": "203.0.113.7" })).status).toBe(200);
      }
      expect(consumeRateLimit).toHaveBeenLastCalledWith({
        key: "quality:203.0.113.7",
        limit: 20,
        windowMs: 60_000,
      });
      expect(counts.get("quality:203.0.113.7")).toBe(20);

      const limited = await get({ "x-real-ip": "203.0.113.7" });
      expect(limited.status).toBe(429);
      expect(await limited.json()).toEqual({ error: "RATE_LIMITED" });

      serve("cache");
      expect((await get({ "x-real-ip": "203.0.113.7" })).status).toBe(200);
    });

    it("ignores an X-Forwarded-For forged by the client", async () => {
      const counts = memoryLimiter();
      serve("remote");
      for (let index = 0; index < 20; index += 1) {
        await get({ "x-real-ip": "203.0.113.7" });
      }
      // What Traefik forwards when the client sent its own X-Forwarded-For.
      const forged = await get({
        "x-forwarded-for": "198.51.100.99, 203.0.113.7",
        "x-real-ip": "203.0.113.7",
      });
      expect(forged.status).toBe(429);
      expect([...counts.keys()]).toEqual(["quality:203.0.113.7"]);
    });
  });
});
