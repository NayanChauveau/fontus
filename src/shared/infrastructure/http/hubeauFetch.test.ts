import { describe, expect, it, vi } from "vitest";
import { HUBEAU_LIMITS, hubeauFetch } from "./hubeauFetch";

describe("HUBEAU_LIMITS", () => {
  it("keeps Hub’Eau calls few, short and bounded for the whole process", () => {
    expect(HUBEAU_LIMITS).toEqual({
      maxConcurrent: 4,
      maxQueue: 24,
      maxQueueWaitMs: 10_000,
      perMinute: 300,
      failureThreshold: 5,
      openMs: 60_000,
      timeoutMs: 8_000,
    });
  });

  it("sends requests through the global fetch, with a timeout", async () => {
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    const url = new URL("https://hubeau.eaufrance.fr/api/v1/qualite_eau_potable/communes_udi");

    expect((await hubeauFetch(url, {})).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(url, { signal: expect.any(AbortSignal) });
    vi.unstubAllGlobals();
  });
});
