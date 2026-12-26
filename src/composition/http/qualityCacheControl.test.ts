import { describe, expect, it } from "vitest";
import { qualityCacheControl } from "./qualityCacheControl";

const NOW = new Date("2026-09-02T08:00:00.000Z");
const hoursAgo = (hours: number) =>
  new Date(NOW.getTime() - hours * 3_600_000).toISOString();

describe("qualityCacheControl", () => {
  it("lets browsers keep a fresh cached answer an hour and shared caches a day", () => {
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(1), stale: false }, NOW),
    ).toBe("public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600");
  });

  it("never lets a copy outlive the seven days of the Postgres cache", () => {
    // 7 days minus 30 minutes ago: 30 minutes of freshness left.
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(7 * 24 - 0.5), stale: false }, NOW),
    ).toBe("public, max-age=1800, s-maxage=1800");
    // A day and a half left: shared caches get a day, then half a day of grace at most.
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(5.5 * 24), stale: false }, NOW),
    ).toBe("public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600");
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(7 * 24 - 25), stale: false }, NOW),
    ).toBe("public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600");
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(7 * 24 - 24.25), stale: false }, NOW),
    ).toBe("public, max-age=3600, s-maxage=86400, stale-while-revalidate=900");
  });

  it("revalidates a stale answer every time: the page then asks for a refresh", () => {
    expect(qualityCacheControl({ fetchedAt: hoursAgo(8 * 24), stale: true }, NOW)).toBe(
      "public, no-cache",
    );
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(7 * 24 + 1), stale: false }, NOW),
    ).toBe("public, no-cache");
  });

  it("keeps no copy of a refresh, a fallback or an answer the cache did not save", () => {
    expect(
      qualityCacheControl(
        { fetchedAt: hoursAgo(0), stale: false, refresh: true },
        NOW,
      ),
    ).toBe("private, no-store");
    expect(
      qualityCacheControl({ fetchedAt: hoursAgo(1), stale: false, degraded: true }, NOW),
    ).toBe("no-store");
    expect(qualityCacheControl({ fetchedAt: null, stale: false }, NOW)).toBe(
      "no-store",
    );
  });
});
