import { describe, expect, it, vi } from "vitest";
import { ApplicationError } from "@/application/errors/ApplicationError";

const reportError = vi.fn();
const reportWarning = vi.fn();

vi.mock("@/composition/bootstrap", () => ({
  ensureApplication: () => ({ reportError, reportWarning }),
}));

describe("handleRouteError", () => {
  it("reports an ApplicationError and returns 503", async () => {
    reportError.mockReset();
    const { handleRouteError } = await import("./handleRouteError");
    const response = handleRouteError(
      new ApplicationError("ANALYSES_UNAVAILABLE", new Error("timeout")),
      { scope: "analyses", event: "quality_unavailable", context: { networkCode: "013000577" } },
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "ANALYSES_UNAVAILABLE" });
    expect(reportError).toHaveBeenCalledWith({
      scope: "analyses",
      event: "quality_unavailable",
      code: "ANALYSES_UNAVAILABLE",
      cause: expect.any(Error),
      context: { networkCode: "013000577" },
    });
  });

  it("maps rate limits and unexpected application errors", async () => {
    reportError.mockReset();
    reportWarning.mockReset();
    const { handleRouteError } = await import("./handleRouteError");
    const limited = handleRouteError(new ApplicationError("RATE_LIMITED"), {
      scope: "analyses",
      event: "quality_rate_limited",
    });
    expect(limited.status).toBe(429);
    // A visitor over the limit is expected traffic: a warning in the logs, nothing in Sentry.
    expect(reportWarning).toHaveBeenCalledWith(
      expect.objectContaining({ event: "quality_rate_limited", code: "RATE_LIMITED" }),
    );
    expect(reportError).not.toHaveBeenCalled();
    const unexpectedApp = handleRouteError(new ApplicationError("UNEXPECTED"), {
      scope: "analyses",
      event: "quality_unexpected",
    });
    expect(unexpectedApp.status).toBe(500);
  });

  it("answers HUBEAU_BUSY with a 503 and a Retry-After", async () => {
    const { handleRouteError } = await import("./handleRouteError");
    const busy = handleRouteError(
      new ApplicationError("HUBEAU_BUSY", undefined, { retryAfterSeconds: 42 }),
      { scope: "analyses", event: "quality_unavailable" },
    );
    expect(busy.status).toBe(503);
    expect(busy.headers.get("Retry-After")).toBe("42");
    expect(await busy.json()).toEqual({ error: "HUBEAU_BUSY" });

    const noDelay = handleRouteError(new ApplicationError("HUBEAU_BUSY"), {
      scope: "network",
      event: "networks_unavailable",
    });
    expect(noDelay.headers.get("Retry-After")).toBe("30");
  });

  it("reports then returns 500 for an unexpected error", async () => {
    const { handleRouteError } = await import("./handleRouteError");
    const boom = new Error("boom postgres://secret.example/db");
    const response = handleRouteError(boom, {
      scope: "network",
      event: "networks_unavailable",
    });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "UNEXPECTED" });
    expect(reportError).toHaveBeenCalledWith({
      scope: "network",
      event: "networks_unavailable_unexpected",
      cause: expect.objectContaining({
        message: expect.stringContaining("[redacted]"),
      }),
      context: undefined,
    });
  });

  it("keeps a non-Error cause as-is", async () => {
    const { handleRouteError } = await import("./handleRouteError");
    const response = handleRouteError("down", {
      scope: "network",
      event: "networks_unavailable",
    });
    expect(response.status).toBe(500);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ cause: "down" }),
    );
  });
});
