import { describe, expect, it, vi } from "vitest";
import { fetchJson, isHubeauBusy } from "./fetchJson";

describe("fetchJson", () => {
  it("returns the payload when the response is ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ city: "Lyon" })),
    );
    await expect(fetchJson<{ city: string }>("/api/x", undefined)).resolves.toEqual(
      { city: "Lyon" },
    );
    vi.unstubAllGlobals();
  });

  it("throws when the response is an error payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "nope" }, { status: 503 })),
    );
    await expect(fetchJson("/api/x", undefined)).rejects.toThrow("UNAVAILABLE");
    vi.unstubAllGlobals();
  });

  it("keeps the server's error code, so the page can tell Hub’Eau is busy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "HUBEAU_BUSY" }, { status: 503 })),
    );
    const error = await fetchJson("/api/x", undefined).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ message: "UNAVAILABLE", code: "HUBEAU_BUSY" });
    expect(isHubeauBusy(error)).toBe(true);
    vi.unstubAllGlobals();
  });

  it("tells a busy Hub’Eau from other failures", () => {
    expect(isHubeauBusy(new Error("UNAVAILABLE"))).toBe(false);
    expect(isHubeauBusy(null)).toBe(false);
  });

  it("throws on a failed status without an error payload", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 502 })));
    await expect(fetchJson("/api/x", undefined)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    vi.unstubAllGlobals();
  });
});
