import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/shared/infrastructure/db/schema";
import type { AnalysisSample } from "../../domain/Analysis";
import { createDrizzleAnalysesCache } from "./createDrizzleAnalysesCache";

/**
 * Against a real Postgres, with the SQL migrations of supabase/migrations. Skipped unless
 * TEST_DATABASE_URL names a server where a throwaway database may be created, e.g.
 * `docker run -d --rm -e POSTGRES_PASSWORD=postgres -p 55433:5432 postgres:18.7-alpine`, then
 * TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55433/postgres pnpm test.
 */
const adminUrl = process.env.TEST_DATABASE_URL;
const MIGRATIONS_DIR = join(import.meta.dirname, "../../../../../supabase/migrations");
const PER_NETWORK_MIGRATION = "20261226120000_samples_per_network.sql";

const A = "033000001";
const B = "033000002";
const fetchedAt = new Date("2026-12-26T08:00:00.000Z");

function sample(
  code: string,
  udiCode: string,
  sampledAt: string,
  parameterCodes: string[] = ["1339"],
): AnalysisSample {
  return {
    code,
    udiCode,
    sampledAt: new Date(sampledAt),
    conclusion: "conforme",
    conformiteLimitesBact: "C",
    conformiteLimitesPc: "C",
    communeInsee: "33063",
    source: "hubeau",
    measurements: parameterCodes.map((parameterCode) => ({
      parameterCode,
      parameterLabel: `p${parameterCode}`,
      rawText: "1",
      numericValue: 1,
      qualifier: "eq" as const,
      unit: "mg/L",
    })),
  };
}

async function migrationFiles(): Promise<string[]> {
  return (await readdir(MIGRATIONS_DIR)).filter((name) => name.endsWith(".sql")).sort();
}

async function applyMigrations(
  sql: postgres.Sql,
  names: readonly string[],
): Promise<void> {
  for (const name of names) {
    await sql.unsafe(await readFile(join(MIGRATIONS_DIR, name), "utf8"));
  }
}

describe.skipIf(!adminUrl)("createDrizzleAnalysesCache on Postgres", () => {
  const databaseName = `fontus_cache_test_${process.pid}_${Date.now()}`;
  let admin: postgres.Sql;
  let sql: postgres.Sql;

  beforeAll(async () => {
    admin = postgres(adminUrl!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`create database ${databaseName}`);
    const url = new URL(adminUrl!);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 4, onnotice: () => {} });
    // The schema production has before this release; the first test migrates it.
    await applyMigrations(
      sql,
      (await migrationFiles()).filter((name) => name < PER_NETWORK_MIGRATION),
    );
  });

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
    await admin?.unsafe(`drop database if exists ${databaseName} with (force)`);
    await admin?.end({ timeout: 5 });
  });

  it("migrates the old shared-sample cache: clears it once, keeps the rest, then is idempotent", async () => {
    const all = await migrationFiles();
    expect(all).toContain(PER_NETWORK_MIGRATION);

    // The cache as production holds it before this release: one row per sample code.
    await sql`insert into udis (code, name) values (${A}, 'A'), (${B}, 'B')`;
    await sql`insert into samples (code, udi_code, sampled_at, source)
      values ('old', ${A}, now(), 'hubeau')`;
    await sql`insert into measurements
      (sample_code, parameter_code, parameter_label, raw_text, qualifier)
      values ('old', '1339', 'Nitrites', '1', 'eq')`;
    await sql`insert into sync_jobs (scope, fetched_at, window_from, status) values
      (${`udi:${A}`}, now(), '2024-01-01', 'ok'),
      ('commune:33063:2026', now(), null, 'ok')`;

    await applyMigrations(sql, all);

    expect(await sql`select code from samples`).toHaveLength(0);
    expect(await sql`select sample_code from measurements`).toHaveLength(0);
    expect((await sql`select scope from sync_jobs`).map((row) => row.scope)).toEqual([
      "commune:33063:2026",
    ]);
    expect((await sql`select code from udis order by code`).map((row) => row.code)).toEqual([
      A,
      B,
    ]);

    // Each release re-runs every migration: the second run must keep what was cached since.
    const cache = createDrizzleAnalysesCache(drizzle(sql, { schema }) as never);
    await cache.write({
      networkCode: A,
      samples: [sample("kept", A, "2026-12-01T00:00:00.000Z")],
      fetchedAt,
      windowFrom: "2024-12-26",
    });
    await applyMigrations(sql, all);
    expect((await cache.read(A))?.samples.map((row) => row.code)).toEqual(["kept"]);
  });

  it("keeps a sample shared by two networks in both after either is cached", async () => {
    const cache = createDrizzleAnalysesCache(drizzle(sql, { schema }) as never);
    const shared = "shared-1";

    await cache.write({
      networkCode: A,
      samples: [
        sample(shared, A, "2026-12-10T00:00:00.000Z", ["1339", "1340"]),
        sample("a-only", A, "2026-11-01T00:00:00.000Z"),
      ],
      fetchedAt,
      windowFrom: "2024-12-26",
    });
    await cache.write({
      networkCode: B,
      samples: [sample(shared, B, "2026-12-10T00:00:00.000Z", ["1339"])],
      fetchedAt,
      windowFrom: "2024-12-26",
    });

    const a = await cache.read(A);
    const b = await cache.read(B);
    expect(a?.samples.map((row) => row.code).sort()).toEqual(["a-only", shared]);
    expect(
      a?.samples.find((row) => row.code === shared)?.measurements.map((row) => row.parameterCode).sort(),
    ).toEqual(["1339", "1340"]);
    expect(b?.samples.map((row) => row.code)).toEqual([shared]);
    expect(b?.samples[0]?.udiCode).toBe(B);
    expect(b?.samples[0]?.measurements.map((row) => row.parameterCode)).toEqual(["1339"]);

    // Rewriting A replaces A's snapshot only.
    await cache.write({
      networkCode: A,
      samples: [sample("a-new", A, "2026-12-20T00:00:00.000Z")],
      fetchedAt,
      windowFrom: "2024-12-26",
    });
    expect((await cache.read(A))?.samples.map((row) => row.code)).toEqual(["a-new"]);
    expect((await cache.read(B))?.samples.map((row) => row.code)).toEqual([shared]);
  });

  it("caches an empty network, but never over a network that has samples", async () => {
    const cache = createDrizzleAnalysesCache(drizzle(sql, { schema }) as never);
    const empty = "033000003";

    await cache.write({ networkCode: empty, samples: [], fetchedAt, windowFrom: "2023-12-26" });
    expect(await cache.read(empty)).toEqual({
      networkCode: empty,
      samples: [],
      fetchedAt,
      windowFrom: "2023-12-26",
    });

    const before = await cache.read(B);
    await cache.write({ networkCode: B, samples: [], fetchedAt: new Date(), windowFrom: "2023-12-26" });
    expect(await cache.read(B)).toEqual(before);
  });
});
