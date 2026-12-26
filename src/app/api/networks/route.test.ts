import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const execute = vi.fn();
const reportError = vi.fn();
const consumeRateLimit = vi.fn(async () => true);

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({
    listDistributionNetworksUseCase: { execute },
    reportError,
    reportWarning: vi.fn(),
    consumeRateLimit,
  }),
}));

describe("GET /api/networks", () => {
  beforeEach(() => {
    execute.mockReset();
    consumeRateLimit.mockReset();
    consumeRateLimit.mockResolvedValue(true);
  });

  it("rejects an invalid citycode", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/networks"));
    expect(response.status).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns networks", async () => {
    execute.mockResolvedValueOnce({ confidence: "exact", networks: [] });
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/networks?citycode=33063"),
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith("33063", {
      refresh: false,
      beforeRemoteFetch: expect.any(Function),
    });
  });

  it("asks the use case to refresh when requested", async () => {
    execute.mockResolvedValueOnce({ confidence: "exact", networks: [] });
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/networks?citycode=33063&refresh=1"),
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith("33063", {
      refresh: true,
      beforeRemoteFetch: expect.any(Function),
    });
  });

  it("maps application errors to 503", async () => {
    execute.mockRejectedValueOnce(new ApplicationError("NETWORKS_UNAVAILABLE"));
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/networks?citycode=33063"),
    );
    expect(response.status).toBe(503);
  });

  it("returns 500 for unexpected errors", async () => {
    execute.mockRejectedValueOnce(new Error("boom"));
    const { GET } = await import("./route");
    const response = await GET(
      new Request("http://localhost/api/networks?citycode=33063"),
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "UNEXPECTED" });
  });

  it("counts only the requests that go to Hub’Eau", async () => {
    const { GET } = await import("./route");
    const request = () =>
      new Request("http://localhost/api/networks?citycode=33063", {
        headers: { "x-real-ip": "203.0.113.7" },
      });

    execute.mockResolvedValueOnce({ source: "cache", networks: [] });
    expect((await GET(request())).status).toBe(200);
    expect(consumeRateLimit).not.toHaveBeenCalled();

    execute.mockImplementation(
      async (
        _citycode: string,
        options: { beforeRemoteFetch: () => Promise<void> },
      ) => {
        await options.beforeRemoteFetch();
        return { source: "remote", networks: [] };
      },
    );
    expect((await GET(request())).status).toBe(200);
    expect(consumeRateLimit).toHaveBeenCalledTimes(1);

    consumeRateLimit.mockResolvedValueOnce(false);
    expect((await GET(request())).status).toBe(429);
  });
});
