import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const execute = vi.fn();
const reportError = vi.fn();
const consumeRateLimit =
  vi.fn<
    (input: { key: string; limit: number; windowMs: number }) => Promise<boolean>
  >();

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({
    getNetworkWaterQualityUseCase: { execute },
    reportError,
    consumeRateLimit,
  }),
}));

describe("GET /api/udi/:code/quality", () => {
  beforeEach(() => {
    execute.mockReset();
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
