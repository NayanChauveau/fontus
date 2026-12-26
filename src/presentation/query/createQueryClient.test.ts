import { describe, expect, it } from "vitest";
import { fetchJson } from "@/components/fetchJson";
import { createQueryClient } from "./createQueryClient";

async function busyError() {
  const original = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: "HUBEAU_BUSY" }, { status: 503 });
  try {
    return await fetchJson("/api/x", undefined).catch((error: unknown) => error);
  } finally {
    globalThis.fetch = original;
  }
}

describe("createQueryClient", () => {
  it("retries a failed query once, but never while Hub’Eau is busy", async () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry;
    expect(typeof retry).toBe("function");
    const shouldRetry = retry as (failureCount: number, error: unknown) => boolean;

    expect(shouldRetry(0, new Error("UNAVAILABLE"))).toBe(true);
    expect(shouldRetry(1, new Error("UNAVAILABLE"))).toBe(false);
    expect(shouldRetry(0, await busyError())).toBe(false);
  });
});
