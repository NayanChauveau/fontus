import { describe, expect, it, vi } from "vitest";
import { createFakeDb } from "@/test/fakeDb";
import { createDrizzleRateLimiter } from "./createDrizzleRateLimiter";

describe("createDrizzleRateLimiter", () => {
  it("allows traffic under the limit and rejects after reset window reuse", async () => {
    const now = new Date("2026-09-02T08:00:00.000Z");
    const limiter = createDrizzleRateLimiter(
      createFakeDb({
        selectResults: [[{ count: 1 }], [{ count: 21 }], [{ count: 1 }]],
      }) as never,
      () => now,
    );

    expect(
      await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 }),
    ).toBe(true);
    expect(
      await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 }),
    ).toBe(false);
    expect(
      await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 }),
    ).toBe(true);
  });

  it("treats a missing returning row as the first hit", async () => {
    const limiter = createDrizzleRateLimiter(
      createFakeDb({ selectResults: [[]] }) as never,
    );
    expect(
      await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 }),
    ).toBe(true);
  });

  it("falls back to an in-memory count when Postgres cannot increment the bucket", async () => {
    let now = new Date("2026-09-02T08:00:00.000Z");
    const limiter = createDrizzleRateLimiter(
      {
        insert: () => {
          throw new Error("relation rate_buckets does not exist");
        },
      } as never,
      () => now,
    );
    const hit = (key = "suggest:1") => limiter.consume({ key, limit: 2, windowMs: 60_000 });
    expect([await hit(), await hit(), await hit()]).toEqual([true, true, false]);
    expect(await hit("suggest:2")).toBe(true);
    now = new Date("2026-09-02T08:01:00.000Z");
    expect(await hit()).toBe(true);
  });

  it("keeps the in-memory fallback bounded", async () => {
    const limiter = createDrizzleRateLimiter(
      {
        insert: () => {
          throw new Error("down");
        },
      } as never,
      () => new Date("2026-09-02T08:00:00.000Z"),
      { memoryMaxKeys: 2 },
    );
    const hit = (key: string) => limiter.consume({ key, limit: 1, windowMs: 60_000 });
    expect(await hit("a")).toBe(true);
    expect(await hit("a")).toBe(false);
    await hit("b");
    await hit("c");
    // "a", the oldest, was dropped to stay within two keys: it starts again.
    expect(await hit("a")).toBe(true);
  });

  it("deletes expired buckets about once every 100 calls", async () => {
    const now = new Date("2026-09-02T08:00:00.000Z");
    const where = vi.fn(async () => undefined);
    const del = vi.fn(() => ({ where }));
    const db = { ...createFakeDb({ selectResults: [[{ count: 1 }], [{ count: 1 }]] }), delete: del };
    const draws = [0.5, 0.004];
    const limiter = createDrizzleRateLimiter(db as never, () => now, {
      random: () => draws.shift() ?? 0.5,
    });

    await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 });
    expect(del).not.toHaveBeenCalled();
    await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 });
    expect(del).toHaveBeenCalledTimes(1);
    expect(where).toHaveBeenCalledTimes(1);
  });

  it("never fails a request because the purge failed", async () => {
    const db = {
      ...createFakeDb({ selectResults: [[{ count: 1 }]] }),
      delete: () => ({ where: async () => Promise.reject(new Error("lock timeout")) }),
    };
    const limiter = createDrizzleRateLimiter(db as never, undefined, { random: () => 0 });
    expect(
      await limiter.consume({ key: "ip:quality", limit: 20, windowMs: 60_000 }),
    ).toBe(true);
  });
});
