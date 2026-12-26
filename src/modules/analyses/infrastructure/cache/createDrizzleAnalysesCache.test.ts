import { PgDialect } from "drizzle-orm/pg-core";
import { getTableName, type SQL, type Table } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "@/test/fakeDb";
import {
  createDrizzleAnalysesCache,
  udiAdvisoryLockKey,
  udiSyncScope,
  uniqueAnalysisSamples,
} from "./createDrizzleAnalysesCache";

const sample = {
  code: "s1",
  udiCode: "033001214",
  sampledAt: new Date("2026-06-18T11:40:00.000Z"),
  conclusion: "conforme",
  conformiteLimitesBact: "C",
  conformiteLimitesPc: "C",
  communeInsee: "33063",
  source: "hubeau",
  measurements: [
    {
      parameterCode: "1339",
      parameterLabel: "Nitrites",
      rawText: "<0,01",
      numericValue: 0.01,
      qualifier: "lt" as const,
      unit: "mg/L",
    },
  ],
};

describe("createDrizzleAnalysesCache", () => {
  it("dedupes samples by code within one snapshot", () => {
    const duplicate = {
      ...sample,
      measurements: [
        sample.measurements[0]!,
        { ...sample.measurements[0]!, parameterCode: "1340" },
      ],
    };
    const merged = uniqueAnalysisSamples([sample, duplicate]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.measurements.map((row) => row.parameterCode)).toEqual([
      "1339",
      "1340",
    ]);
  });

  it("scopes every delete of a write to the network it caches", async () => {
    // One Hub’Eau sample can belong to several networks: caching network B must not delete the
    // copy network A holds (a delete by sample code alone did, see the Postgres test).
    const db = createFakeDb({ selectResults: [[]] });
    const deletes: Array<{ sql: string; params: unknown[] }> = [];
    const dialect = new PgDialect();
    db.delete = () => ({
      where: async (condition?: unknown) => {
        deletes.push(dialect.sqlToQuery(condition as SQL));
        return undefined;
      },
    });
    const cache = createDrizzleAnalysesCache(db as never);
    await cache.write({
      networkCode: "033001214",
      samples: [sample],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });

    expect(deletes).toHaveLength(2);
    for (const query of deletes) {
      expect(query.sql).toMatch(/^"(measurements|samples)"\."udi_code" = \$1$/);
      expect(query.params).toEqual(["033001214"]);
    }
  });

  it("reads an empty snapshot without reading samples, and gives it no version", async () => {
    const fetchedAt = new Date("2026-09-01T00:00:00.000Z");
    const cache = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [
          [{ fetchedAt, windowFrom: "2023-09-02", status: "empty" }],
          [{ code: "must-not-be-read" }],
        ],
      }) as never,
    );
    expect(await cache.read("033001214")).toEqual({
      networkCode: "033001214",
      samples: [],
      fetchedAt,
      windowFrom: "2023-09-02",
    });

    const version = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ fetchedAt, windowFrom: "2023-09-02", status: "empty" }]],
      }) as never,
    );
    expect(await version.readVersion("033001214")).toBeNull();
  });

  it("writes an empty snapshot only over a network without samples", async () => {
    const inserted: string[] = [];
    function trackingDb(existingStatus: string | null) {
      const db = createFakeDb({
        selectResults: [existingStatus ? [{ status: existingStatus }] : []],
      });
      const insert = db.insert.bind(db);
      db.insert = ((table: unknown) => {
        inserted.push(getTableName(table as Table));
        return insert();
      }) as typeof db.insert;
      return db;
    }

    await createDrizzleAnalysesCache(trackingDb(null) as never).write({
      networkCode: "033001214",
      samples: [],
      fetchedAt: new Date(),
      windowFrom: "2023-09-02",
    });
    expect(inserted).toEqual(["sync_jobs"]);

    inserted.length = 0;
    await createDrizzleAnalysesCache(trackingDb("ok") as never).write({
      networkCode: "033001214",
      samples: [],
      fetchedAt: new Date(),
      windowFrom: "2023-09-02",
    });
    expect(inserted).toEqual([]);
  });

  it("builds the udi sync scope", () => {
    expect(udiSyncScope("033001214")).toBe("udi:033001214");
    expect(udiAdvisoryLockKey("033001214")).toBeTypeOf("number");
    expect(udiAdvisoryLockKey("033001214")).toBe(udiAdvisoryLockKey("033001214"));
    expect(udiAdvisoryLockKey("033001214")).not.toBe(udiAdvisoryLockKey("013000577"));
  });

  it("returns null without a fresh job", async () => {
    const cache = createDrizzleAnalysesCache(createFakeDb() as never);
    expect(await cache.read("033001214")).toBeNull();

    const noWindow = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ fetchedAt: new Date(), windowFrom: null, status: "ok" }]],
      }) as never,
    );
    expect(await noWindow.read("033001214")).toBeNull();
  });

  it("returns null for a job without samples or without ok status", async () => {
    const empty = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [
          [
            {
              fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
              windowFrom: "2025-09-02",
              status: "ok",
            },
          ],
          [],
        ],
      }) as never,
    );
    expect(await empty.read("033001214")).toBeNull();

    const pending = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [
          [
            {
              fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
              windowFrom: "2025-09-02",
              status: "pending",
            },
          ],
        ],
      }) as never,
    );
    expect(await pending.read("033001214")).toBeNull();
  });

  it("reads the cache version from the sync job alone", async () => {
    const fetchedAt = new Date("2026-09-01T00:00:00.000Z");
    const cache = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ fetchedAt, windowFrom: "2025-09-02", status: "ok" }]],
      }) as never,
    );
    expect(await cache.readVersion("033001214")).toEqual({
      fetchedAt,
      windowFrom: "2025-09-02",
    });

    const none = createDrizzleAnalysesCache(createFakeDb() as never);
    expect(await none.readVersion("033001214")).toBeNull();

    const pending = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ fetchedAt, windowFrom: "2025-09-02", status: "pending" }]],
      }) as never,
    );
    expect(await pending.readVersion("033001214")).toBeNull();

    const noWindow = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ fetchedAt, windowFrom: null, status: "ok" }]],
      }) as never,
    );
    expect(await noWindow.readVersion("033001214")).toBeNull();
  });

  it("reads samples and skips orphan measurements", async () => {
    const cache = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [
          [
            {
              fetchedAt: new Date("2026-09-01T00:00:00.000Z"),
              windowFrom: "2025-09-02",
              status: "ok",
            },
          ],
          [
            {
              code: "s1",
              udiCode: "033001214",
              sampledAt: sample.sampledAt,
              conclusion: "conforme",
              conformiteLimitesBact: "C",
              conformiteLimitesPc: "C",
              communeInsee: "33063",
              source: "hubeau",
            },
          ],
          [
            {
              sampleCode: "s1",
              parameterCode: "1339",
              parameterLabel: "Nitrites",
              rawText: "<0,01",
              numericValue: "0.01",
              qualifier: "lt",
              unit: "mg/L",
            },
            {
              sampleCode: "missing",
              parameterCode: "1",
              parameterLabel: "x",
              rawText: "1",
              numericValue: null,
              qualifier: "eq",
              unit: null,
            },
          ],
        ],
      }) as never,
    );

    const cached = await cache.read("033001214");
    expect(cached?.samples[0]?.measurements[0]?.numericValue).toBe(0.01);
    expect(cached?.samples[0]?.measurements).toHaveLength(1);
  });

  it("writes empty and non-empty snapshots", async () => {
    const cache = createDrizzleAnalysesCache(
      createFakeDb({
        selectResults: [[{ code: "old" }]],
      }) as never,
    );

    await cache.write({
      networkCode: "033001214",
      samples: [],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });
    await cache.write({
      networkCode: "033001214",
      samples: [sample],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });
    await cache.write({
      networkCode: "033001214",
      samples: [
        {
          ...sample,
          measurements: [
            { ...sample.measurements[0]!, numericValue: null },
          ],
        },
      ],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });
    await cache.write({
      networkCode: "033001214",
      samples: [sample, { ...sample, measurements: [] }],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });
  });

  it("takes a transaction-scoped advisory lock while writing", async () => {
    const db = createFakeDb({
      selectResults: [[{ code: "old" }]],
    });
    const executed: unknown[] = [];
    const originalExecute = db.execute.bind(db);
    db.execute = async (query?: unknown) => {
      executed.push(query);
      return originalExecute();
    };
    const cache = createDrizzleAnalysesCache(db as never);
    await cache.write({
      networkCode: "033001214",
      samples: [sample],
      fetchedAt: new Date(),
      windowFrom: "2025-09-02",
    });
    expect(
      executed.some((query) =>
        JSON.stringify(query).includes("pg_advisory_xact_lock"),
      ),
    ).toBe(true);
  });
});
