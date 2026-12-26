import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const execute = vi.fn();
const reportError = vi.fn();
const reportWarning = vi.fn();
const consumeRateLimit = vi.fn(async () => true);

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({
    resolveAddressUseCase: { execute },
    reportError,
    reportWarning,
    consumeRateLimit,
  }),
}));

describe("POST /api/addresses/resolve", () => {
  beforeEach(() => {
    execute.mockReset();
    consumeRateLimit.mockReset();
    consumeRateLimit.mockResolvedValue(true);
  });

  it("resolves a valid body", async () => {
    execute.mockResolvedValueOnce({ address: null });
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/addresses/resolve", {
        method: "POST",
        body: JSON.stringify({ id: "1", label: "Bordeaux" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith({ id: "1", label: "Bordeaux" });
  });

  it("accepts invalid JSON as empty fields", async () => {
    execute.mockResolvedValueOnce({ address: null });
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/addresses/resolve", {
        method: "POST",
        body: "not-json",
      }),
    );
    expect(response.status).toBe(200);
    expect(execute).toHaveBeenCalledWith({ id: "", label: "" });
  });

  it("maps application errors to 503", async () => {
    execute.mockRejectedValueOnce(new ApplicationError("GEOCODING_UNAVAILABLE"));
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/addresses/resolve", {
        method: "POST",
        body: JSON.stringify({ id: 1, label: 2 }),
      }),
    );
    expect(response.status).toBe(503);
  });

  it("checks the rate limit before reading the body", async () => {
    consumeRateLimit.mockResolvedValueOnce(false);
    const { POST } = await import("./route");
    const request = new Request("http://localhost/api/addresses/resolve", {
      method: "POST",
      body: JSON.stringify({ id: "1", label: "Bordeaux" }),
    });
    const response = await POST(request);
    expect(response.status).toBe(429);
    expect(request.bodyUsed).toBe(false);
    expect(execute).not.toHaveBeenCalled();
  });

  it("refuses a body over 16 KiB", async () => {
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/addresses/resolve", {
        method: "POST",
        body: JSON.stringify({ id: "1", label: "x".repeat(20 * 1024) }),
      }),
    );
    expect(response.status).toBe(413);
    expect(execute).not.toHaveBeenCalled();
  });

  it("returns 500 for unexpected errors", async () => {
    execute.mockRejectedValueOnce(new Error("boom"));
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/addresses/resolve", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "UNEXPECTED" });
  });
});
