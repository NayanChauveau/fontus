import { describe, expect, it } from "vitest";
import { createFakeDb } from "@/test/fakeDb";
import {
  communeSyncScope,
  createDrizzleNetworkCache,
} from "./createDrizzleNetworkCache";

describe("createDrizzleNetworkCache", () => {
  it("builds the commune sync scope", () => {
    expect(communeSyncScope("33063", 2026)).toBe("commune:33063:2026");
  });

  it("returns null without a job", async () => {
    const cache = createDrizzleNetworkCache(createFakeDb() as never);
    expect(await cache.read("33063", 2026)).toBeNull();
  });

  it("reads grouped links", async () => {
    const cache = createDrizzleNetworkCache(
      createFakeDb({
        selectResults: [
          [{ fetchedAt: new Date("2026-09-01T00:00:00.000Z") }],
          [
            {
              citycode: "33063",
              city: "Bordeaux",
              networkCode: "033001214",
              networkName: "PAULIN",
              neighborhood: "Centre",
              year: 2026,
              supplyStartedOn: null,
            },
          ],
        ],
      }) as never,
    );

    const cached = await cache.read("33063", 2026);
    expect(cached?.links[0]?.networkCode).toBe("033001214");
    expect(cached?.city).toBe("Bordeaux");
  });

  it("falls back to an empty city when the job has no rows", async () => {
    const cache = createDrizzleNetworkCache(
      createFakeDb({
        selectResults: [[{ fetchedAt: new Date("2026-09-01T00:00:00.000Z") }], []],
      }) as never,
    );

    const cached = await cache.read("33063", 2026);
    expect(cached?.city).toBe("");
    expect(cached?.links).toEqual([]);
  });

  it("writes one row per network when Hub'Eau repeats it for several neighborhoods", async () => {
    // Postgres refuses a multi-row insert that repeats the primary key (commune, udi, year):
    // the whole commune then stayed out of the cache (prod, 2026-12-26, communes 83137 and 76351).
    const fake = createFakeDb();
    const inserted: Record<string, unknown>[][] = [];
    const recording = {
      ...fake,
      insert: () => {
        const builder = fake.insert();
        return {
          values: (rows: Record<string, unknown> | Record<string, unknown>[]) => {
            const list = Array.isArray(rows) ? rows : [rows];
            if (list.every((row) => "udiCode" in row && "communeInsee" in row)) {
              const keys = list.map((row) => `${row.communeInsee}:${row.udiCode}:${row.year}`);
              if (new Set(keys).size !== keys.length) {
                throw new Error('duplicate key value violates unique constraint "udi_commune_years_pkey"');
              }
              inserted.push(list);
            }
            return builder.values();
          },
        };
      },
    };
    const db = { ...recording, transaction: async <T>(fn: (tx: typeof recording) => Promise<T>) => fn(recording) };
    const cache = createDrizzleNetworkCache(db as never);
    const link = {
      citycode: "83137",
      city: "Toulon",
      networkCode: "083004056",
      networkName: "TOULON",
      year: 2026,
    };

    await cache.write({
      citycode: "83137",
      city: "Toulon",
      year: 2026,
      links: [
        { ...link, neighborhood: "Centre, Mourillon", supplyStartedOn: "2024-03-01" },
        { ...link, neighborhood: "Mourillon, Le Pont-du-Las", supplyStartedOn: "2023-01-01" },
        { ...link, networkCode: "083004057", networkName: "LA SEYNE", neighborhood: null, supplyStartedOn: null },
      ],
      fetchedAt: new Date(),
    });

    expect(inserted).toEqual([
      [
        {
          communeInsee: "83137",
          udiCode: "083004056",
          year: 2026,
          neighborhood: "Centre, Mourillon, Le Pont-du-Las",
          supplyStartedOn: "2023-01-01",
        },
        { communeInsee: "83137", udiCode: "083004057", year: 2026, neighborhood: null, supplyStartedOn: null },
      ],
    ]);
  });

  it("writes empty and non-empty communes", async () => {
    const cache = createDrizzleNetworkCache(createFakeDb() as never);
    await cache.write({
      citycode: "33063",
      city: "",
      year: 2026,
      links: [],
      fetchedAt: new Date(),
    });
    await cache.write({
      citycode: "33063",
      city: "Bordeaux",
      year: 2026,
      links: [
        {
          citycode: "33063",
          city: "Bordeaux",
          networkCode: "033001214",
          networkName: "PAULIN",
          neighborhood: "Centre",
          year: 2026,
          supplyStartedOn: null,
        },
        {
          citycode: "33063",
          city: "Bordeaux",
          networkCode: "033001214",
          networkName: "PAULIN",
          neighborhood: "Nord",
          year: 2026,
          supplyStartedOn: null,
        },
      ],
      fetchedAt: new Date(),
    });
  });
});
