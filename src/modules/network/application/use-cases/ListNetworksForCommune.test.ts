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

  describe("January rollover", () => {
    // 4 January 2027: Hub’Eau has no 2027 list yet, and the 2026 list was cached in November.
    const january = () => new Date("2027-01-04T10:00:00.000Z");
    const bordeaux2026 = bordeaux.map((link) => ({ ...link, year: 2026 }));
    const staleLastYear: CachedCommuneNetworks = {
      citycode: "33063",
      city: "Bordeaux",
      year: 2026,
      links: bordeaux2026,
      fetchedAt: new Date("2026-11-20T10:00:00.000Z"),
    };
    const expiredEmptyThisYear: CachedCommuneNetworks = {
      citycode: "33063",
      city: "",
      year: 2027,
      links: [],
      fetchedAt: new Date("2027-01-02T10:00:00.000Z"),
    };
    const hubeauDown = () => ({
      calls: 0,
      async listByCommune(): Promise<RawUdiLink[]> {
        this.calls += 1;
        throw new Error("HUBEAU_REQUEST_FAILED");
      },
    });

    it("serves last year's stale list from the cache before going to Hub’Eau", async () => {
      const gateway = hubeauDown();
      const { cache } = createMemoryCache([staleLastYear, expiredEmptyThisYear]);
      const useCase = new ListNetworksForCommune(gateway, cache, january);

      const result = await useCase.execute("33063");

      expect(gateway.calls).toBe(0);
      expect(result.source).toBe("cache");
      expect(result.stale).toBe(true);
      expect(result.commune.year).toBe(2026);
      expect(result.confidence).toBe("ambiguous");
      expect(result.commune.networks).toHaveLength(2);
    });

    it("gives the server render last year's list when this year was never fetched", async () => {
      const gateway = hubeauDown();
      const { cache } = createMemoryCache([staleLastYear]);
      const useCase = new ListNetworksForCommune(gateway, cache, january);
      const cacheOnly = new Error("CACHE_ONLY");

      const result = await useCase.execute("33063", {
        beforeRemoteFetch: () => Promise.reject(cacheOnly),
      });

      expect(gateway.calls).toBe(0);
      expect(result.commune.year).toBe(2026);
      expect(result.stale).toBe(true);
    });

    it("falls back to last year's list when the refresh finds Hub’Eau down", async () => {
      const gateway = hubeauDown();
      const { cache } = createMemoryCache([staleLastYear, expiredEmptyThisYear]);
      const useCase = new ListNetworksForCommune(gateway, cache, january);

      const result = await useCase.execute("33063", { refresh: true });

      expect(gateway.calls).toBe(1);
      expect(result.source).toBe("cache");
      expect(result.stale).toBe(true);
      expect(result.commune.year).toBe(2026);
    });

    it("falls back to a cached list when the quota refuses a refresh", async () => {
      const gateway = hubeauDown();
      const { cache } = createMemoryCache([staleLastYear]);
      const useCase = new ListNetworksForCommune(gateway, cache, january);

      const result = await useCase.execute("33063", {
        refresh: true,
        beforeRemoteFetch: () => Promise.reject(new Error("RATE_LIMITED")),
      });

      expect(gateway.calls).toBe(0);
      expect(result.commune.year).toBe(2026);
      expect(result.stale).toBe(true);
    });

    it("still fails with Hub’Eau's error when nothing is cached", async () => {
      const gateway = hubeauDown();
      const useCase = new ListNetworksForCommune(
        gateway,
        createMemoryCache().cache,
        january,
      );

      await expect(useCase.execute("33063")).rejects.toThrow("HUBEAU_REQUEST_FAILED");
    });

    it("serves last year's list as settled once this year is known empty and last year is fresh", async () => {
      const gateway = hubeauDown();
      const { cache } = createMemoryCache([
        { ...staleLastYear, fetchedAt: new Date("2027-01-02T10:00:00.000Z") },
        { ...expiredEmptyThisYear, fetchedAt: new Date("2027-01-04T09:00:00.000Z") },
      ]);
      const useCase = new ListNetworksForCommune(gateway, cache, january);

      const result = await useCase.execute("33063");

      expect(gateway.calls).toBe(0);
      expect(result.stale).toBe(false);
      expect(result.commune.year).toBe(2026);
    });
  });

  it("prefers this year's stale list to last year's when a refresh finds Hub’Eau down", async () => {
    const { cache } = createMemoryCache([
      {
        citycode: "33063",
        city: "Bordeaux",
        year: 2025,
        links: bordeaux.map((link) => ({ ...link, year: 2025 })),
        fetchedAt: new Date("2025-11-01T10:00:00.000Z"),
      },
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
          throw new Error("HUBEAU_REQUEST_FAILED");
        },
      },
      cache,
      now,
    );

    const result = await useCase.execute("33063", { refresh: true });

    expect(result.commune.year).toBe(2026);
    expect(result.source).toBe("cache");
    expect(result.stale).toBe(true);
  });

  describe("coalescing", () => {
    it("shares one Hub’Eau lookup between concurrent requests for the same commune", async () => {
      let calls = 0;
      let release: (links: RawUdiLink[]) => void = () => {};
      const gateway = {
        listByCommune() {
          calls += 1;
          return new Promise<RawUdiLink[]>((resolve) => {
            release = resolve;
          });
        },
      };
      let quota = 0;
      const beforeRemoteFetch = async () => {
        quota += 1;
      };
      const useCase = new ListNetworksForCommune(gateway, createMemoryCache().cache, now);

      const first = useCase.execute("33063", { beforeRemoteFetch });
      await new Promise((resolve) => setTimeout(resolve, 0));
      // Arriving while the first lookup runs: they join it, without spending their quota.
      const second = useCase.execute("33063", { beforeRemoteFetch });
      const third = useCase.execute("33063", { refresh: true, beforeRemoteFetch });
      await new Promise((resolve) => setTimeout(resolve, 0));
      release(bordeaux);

      const results = await Promise.all([first, second, third]);
      expect(calls).toBe(1);
      expect(quota).toBe(1);
      expect(results.map((result) => result.commune.networks.length)).toEqual([2, 2, 2]);
    });

    it("still shares the lookup between requests that arrive in the same instant", async () => {
      let calls = 0;
      const useCase = new ListNetworksForCommune(
        {
          async listByCommune() {
            calls += 1;
            return bordeaux;
          },
        },
        createMemoryCache().cache,
        now,
      );

      // Each pays its own quota (it reached it before any lookup started) but Hub’Eau is asked once.
      await Promise.all([useCase.execute("33063"), useCase.execute("33063")]);
      expect(calls).toBe(1);
    });

    it("looks Hub’Eau up again once the shared lookup has settled", async () => {
      let calls = 0;
      const useCase = new ListNetworksForCommune(
        {
          async listByCommune() {
            calls += 1;
            if (calls === 1) {
              throw new Error("HUBEAU_REQUEST_FAILED");
            }
            return bordeaux;
          },
        },
        createMemoryCache().cache,
        now,
      );

      await expect(useCase.execute("33063")).rejects.toThrow("HUBEAU_REQUEST_FAILED");
      expect((await useCase.execute("33063")).source).toBe("remote");
      expect(calls).toBe(2);
    });

    it("keeps lookups for different communes apart", async () => {
      const requested: string[] = [];
      const useCase = new ListNetworksForCommune(
        {
          async listByCommune(citycode) {
            requested.push(citycode);
            return citycode === "33009" ? arbanats : bordeaux;
          },
        },
        createMemoryCache().cache,
        now,
      );

      await Promise.all([useCase.execute("33063"), useCase.execute("33009")]);
      expect(requested.sort()).toEqual(["33009", "33063"]);
    });
  });
});
