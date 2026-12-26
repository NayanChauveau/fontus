import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { groupUdiLinks } from "@/modules/network/domain/groupUdiLinks";
import { linksFromFixture } from "../../scripts/seed-performance-cache.mjs";

const script = path.resolve(import.meta.dirname, "../../scripts/seed-performance-cache.mjs");
const fixture = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../../tests/e2e/fixtures/networks-paris.json"), "utf8"),
) as { citycode: string; city: string; networks: unknown[] };

describe("scripts/seed-performance-cache.mjs", () => {
  it("stores links the app groups back into the fixture's networks", () => {
    const grouped = groupUdiLinks(linksFromFixture(fixture, 2027));
    expect(grouped).toEqual({
      citycode: "75056",
      city: "PARIS",
      year: 2027,
      networks: fixture.networks,
      hiddenNonResidentialCount: 0,
    });
  });

  it("refuses to run without DATABASE_URL, and says how to get one", () => {
    const env = { ...process.env };
    delete env.DATABASE_URL;
    const result = spawnSync(process.execPath, [script], { env, encoding: "utf8", timeout: 20_000 });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/DATABASE_URL est requis/);
    expect(result.stderr).toMatch(/supabase:start/);
  });
});
