import { describe, expect, it } from "vitest";
import type { RawUdiLink } from "../../domain/DistributionNetwork";
import type { CachedCommuneNetworks } from "../ports/NetworkCachePort";
import { ListNetworksForCommune } from "./ListNetworksForCommune";

const bordeaux: RawUdiLink[] = [
  {
    citycode: "33063",
    city: "Bordeaux",
    networkCode: "033001174",
    networkName: "CAP ROUX",
    neighborhood: "Ouest",
    year: 2026,
    supplyStartedOn: "2010-10-15",
  },
  {
    citycode: "33063",
    city: "Bordeaux",
    networkCode: "033001214",
    networkName: "PAULIN",
    neighborhood: "Centre Nord, Rive Droite",
    year: 2026,
    supplyStartedOn: "2010-10-15",
  },
];

const arbanats: RawUdiLink[] = [
  {
    citycode: "33009",
    city: "Arbanats",
    networkCode: "033000432",
    networkName: "COBAS",
    neighborhood: "-",
    year: 2026,
    supplyStartedOn: null,
  },
];

function createMemoryCache(seed: CachedCommuneNetworks[] = []) {
  const store = new Map(
    seed.map((entry) => [`${entry.citycode}:${entry.year}`, entry] as const),
  );

  return {
    store,
    cache: {
      async read(citycode: string, year: number) {
        return store.get(`${citycode}:${year}`) ?? null;
      },
      async write(input: CachedCommuneNetworks) {
        store.set(`${input.citycode}:${input.year}`, input);
      },
    },
  };
}

describe("ListNetworksForCommune", () => {
  const now = () => new Date("2026-09-02T10:00:00.000Z");

  it("marks Bordeaux as ambiguous and does not pick a network", async () => {
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return bordeaux;
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");

    expect(result.confidence).toBe("ambiguous");
    expect(result.source).toBe("remote");
    expect(result.commune.networks).toHaveLength(2);
  });

  it("marks a single-UDI commune as exact", async () => {
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return arbanats;
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33009");

    expect(result.confidence).toBe("exact");
    expect(result.commune.networks).toEqual([
      { code: "033000432", name: "COBAS", neighborhoods: [] },
    ]);
  });

  it("serves a stale populated cache immediately without calling Hub’Eau", async () => {
    let gatewayCalls = 0;
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: bordeaux,
        fetchedAt: new Date("2026-08-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          gatewayCalls += 1;
          return bordeaux;
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");
    expect(gatewayCalls).toBe(0);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(true);
    expect(result.confidence).toBe("ambiguous");
  });

  it("refetches a stale populated cache when refresh is requested", async () => {
    let gatewayCalls = 0;
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: bordeaux,
        fetchedAt: new Date("2026-08-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          gatewayCalls += 1;
          return bordeaux;
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063", { refresh: true });
    expect(gatewayCalls).toBe(1);
    expect(result.source).toBe("remote");
    expect(result.stale).toBe(false);
  });

  it("serves a fresh populated cache when refresh is requested", async () => {
    let gatewayCalls = 0;
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: bordeaux,
        fetchedAt: new Date("2026-09-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          gatewayCalls += 1;
          return [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063", { refresh: true });
    expect(gatewayCalls).toBe(0);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(false);
  });

  it("serves a fresh cache without calling Hub’Eau", async () => {
    let gatewayCalls = 0;
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: bordeaux,
        fetchedAt: new Date("2026-09-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          gatewayCalls += 1;
          return [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");

    expect(gatewayCalls).toBe(0);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(false);
    expect(result.confidence).toBe("ambiguous");
  });

  it("calls the quota once per request that goes to Hub’Eau, never for the cache", async () => {
    let quota = 0;
    const beforeRemoteFetch = async () => {
      quota += 1;
    };
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: bordeaux,
        fetchedAt: new Date("2020-01-01T10:00:00.000Z"),
      },
    ]);
    const cached = new ListNetworksForCommune(
      {
        async listByCommune() {
          throw new Error("Hub’Eau must not be called");
        },
      },
      cache,
      now,
    );
    expect((await cached.execute("33063", { beforeRemoteFetch })).source).toBe(
      "cache",
    );
    expect(quota).toBe(0);

    let gatewayCalls = 0;
    const remote = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          gatewayCalls += 1;
          return year === 2025 ? bordeaux.map((link) => ({ ...link, year: 2025 })) : [];
        },
      },
      createMemoryCache().cache,
      now,
    );
    expect((await remote.execute("33063", { beforeRemoteFetch })).source).toBe(
      "remote",
    );
    expect(gatewayCalls).toBe(2);
    expect(quota).toBe(1);
  });

  it("calls the quota before the previous year when only the current year is cached empty", async () => {
    let quota = 0;
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "",
        year: 2026,
        links: [],
        fetchedAt: new Date("2026-09-02T09:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          return year === 2025 ? bordeaux.map((link) => ({ ...link, year: 2025 })) : [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063", {
      async beforeRemoteFetch() {
        quota += 1;
      },
    });
    expect(result.commune.year).toBe(2025);
    expect(quota).toBe(1);
  });

  it("fetches nothing when the quota refuses the request", async () => {
    let gatewayCalls = 0;
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          gatewayCalls += 1;
          return bordeaux;
        },
      },
      createMemoryCache().cache,
      now,
    );
    const refused = new Error("RATE_LIMITED");

    await expect(
      useCase.execute("33063", {
        async beforeRemoteFetch() {
          throw refused;
        },
      }),
    ).rejects.toBe(refused);
    expect(gatewayCalls).toBe(0);
  });

  it("falls back to the previous year when the current year is empty", async () => {
    const { cache, store } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          return year === 2025 ? bordeaux.map((link) => ({ ...link, year: 2025 })) : [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");

    expect(result.commune.year).toBe(2025);
    expect(result.source).toBe("remote");
    expect(store.get("33063:2026")?.links).toEqual([]);
    expect(store.has("33063:2025")).toBe(true);
  });

  it("looks up Marseille via the commune INSEE, not the arrondissement", async () => {
    const requested: string[] = [];
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(citycode) {
          requested.push(citycode);
          return [
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013000577",
              networkName: "MARSEILLE SAINTE-MARTHE",
              neighborhood: "MARSEILLE CENTRE ET SUD",
              year: 2026,
              supplyStartedOn: null,
            },
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013000519",
              networkName: "MARSEILLE VALLON D'OL",
              neighborhood: "MARSEILLE NORD",
              year: 2026,
              supplyStartedOn: null,
            },
          ];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("13204");

    expect(requested).toEqual(["13055"]);
    expect(result.confidence).toBe("ambiguous");
    expect(result.commune.networks.length).toBeGreaterThan(1);
  });

  it("stays ambiguous when a single UDI remains only after hiding ports", async () => {
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return [
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013006573",
              networkName: "GRAND PORT MARITIME MARSEILLE EST SEM 11",
              neighborhood: "port maritime",
              year: 2026,
              supplyStartedOn: null,
            },
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013000577",
              networkName: "MARSEILLE SAINTE-MARTHE",
              neighborhood: "MARSEILLE CENTRE ET SUD",
              year: 2026,
              supplyStartedOn: null,
            },
          ];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("13204");
    expect(result.commune.networks).toHaveLength(1);
    expect(result.confidence).toBe("ambiguous");
  });

  it("hides Grand Port Maritime UDIs for a household address", async () => {
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return [
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013006573",
              networkName: "GRAND PORT MARITIME MARSEILLE EST SEM 11",
              neighborhood: "port maritime",
              year: 2026,
              supplyStartedOn: null,
            },
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013000577",
              networkName: "MARSEILLE SAINTE-MARTHE",
              neighborhood: "MARSEILLE CENTRE ET SUD",
              year: 2026,
              supplyStartedOn: null,
            },
            {
              citycode: "13055",
              city: "Marseille",
              networkCode: "013000521",
              networkName: "MARSEILLE ST BARNABE",
              neighborhood: "MARSEILLE EST",
              year: 2026,
              supplyStartedOn: null,
            },
          ];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("13204");

    expect(result.commune.networks.map((network) => network.code)).toEqual([
      "013000577",
      "013000521",
    ]);
    expect(result.commune.hiddenNonResidentialCount).toBe(1);
    expect(result.confidence).toBe("ambiguous");
  });

  it("skips Hub’Eau for the current year when the cache is fresh but empty", async () => {
    const requested: number[] = [];
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: [],
        fetchedAt: new Date("2026-09-02T08:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          requested.push(year);
          return year === 2025 ? bordeaux.map((link) => ({ ...link, year: 2025 })) : [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");
    expect(requested).toEqual([2025]);
    expect(result.commune.year).toBe(2025);
  });

  it("refetches the current year when an empty cache is older than 24h", async () => {
    const requested: number[] = [];
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: [],
        fetchedAt: new Date("2026-09-01T09:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          requested.push(year);
          return year === 2026 ? bordeaux : [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");
    expect(requested).toEqual([2026]);
    expect(result.commune.year).toBe(2026);
  });

  it("uses a fresh previous-year cache when the current year is empty", async () => {
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2025,
        links: bordeaux.map((link) => ({ ...link, year: 2025 })),
        fetchedAt: new Date("2026-09-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          return year === 2026 ? [] : [];
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063");
    expect(result.source).toBe("cache");
    expect(result.commune.year).toBe(2025);
  });

  it("ignores a broken cache and still returns Hub’Eau", async () => {
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return arbanats;
        },
      },
      {
        async read() {
          throw new Error("db down");
        },
        async write() {
          throw new Error("db down");
        },
      },
      now,
    );

    const result = await useCase.execute("33009");
    expect(result.source).toBe("remote");
    expect(result.confidence).toBe("exact");
  });

  it("uses the system clock and persists a missing city as empty", async () => {
    const { cache } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return [
            {
              ...arbanats[0]!,
              city: undefined as unknown as string,
            },
          ];
        },
      },
      cache,
    );

    const result = await useCase.execute("33009");
    expect(result.confidence).toBe("exact");
  });

  it("throws instead of returning an empty network list", async () => {
    const requested: number[] = [];
    const { cache, store } = createMemoryCache();
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune(_citycode, year) {
          requested.push(year);
          return [];
        },
      },
      cache,
      now,
    );

    await expect(useCase.execute("99999")).rejects.toThrow(
      "NO_DISTRIBUTION_NETWORK",
    );
    expect(store.get("99999:2026")?.links).toEqual([]);
    expect(store.get("99999:2025")?.links).toEqual([]);

    await expect(useCase.execute("99999")).rejects.toThrow(
      "NO_DISTRIBUTION_NETWORK",
    );
    expect(requested).toEqual([2026, 2025]);
  });

  it("throws when a cache hit cannot be grouped into a commune", async () => {
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2026,
        links: [undefined as unknown as RawUdiLink],
        fetchedAt: new Date("2026-09-01T10:00:00.000Z"),
      },
    ]);
    const useCase = new ListNetworksForCommune(
      {
        async listByCommune() {
          return [];
        },
      },
      cache,
      now,
    );

    await expect(useCase.execute("33063")).rejects.toThrow(
      "NO_DISTRIBUTION_NETWORK",
    );
  });
});
