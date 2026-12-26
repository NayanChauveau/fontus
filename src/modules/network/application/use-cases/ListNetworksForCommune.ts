import type { CommuneNetworks } from "../../domain/DistributionNetwork";
import { groupUdiLinks } from "../../domain/groupUdiLinks";
import { narrowNetworksForAddress } from "../../domain/narrowNetworks";
import { isFreshEmptyYear, isFreshSync } from "../../domain/NetworkConfidence";
import { resolveCommuneInsee } from "../../domain/resolveCommuneInsee";
import { resolveNetworkConfidence } from "../../domain/resolveNetworkConfidence";
import type { CommunesUdiGatewayPort } from "../ports/CommunesUdiGatewayPort";
import type { NetworkCachePort } from "../ports/NetworkCachePort";

export type ListNetworksForCommuneOptions = {
  refresh?: boolean;
  /**
   * Awaited once, before this request's first Hub’Eau call (no usable cache
   * for the current or previous year): the caller's quota. If it throws,
   * nothing is fetched. A response from the cache never calls it.
   */
  beforeRemoteFetch?: () => Promise<void>;
};

export type ListNetworksForCommuneResult = {
  commune: CommuneNetworks;
  confidence: ReturnType<typeof resolveNetworkConfidence>;
  source: "cache" | "remote";
  stale?: boolean;
};

type CachedYear = Awaited<ReturnType<NetworkCachePort["read"]>>;
type Links = Awaited<ReturnType<CommunesUdiGatewayPort["listByCommune"]>>;

export class ListNetworksForCommune {
  /** One Hub’Eau lookup at a time per commune: concurrent requests share it. */
  private readonly inflight = new Map<string, Promise<ListNetworksForCommuneResult>>();

  constructor(
    private readonly gateway: CommunesUdiGatewayPort,
    private readonly cache: NetworkCachePort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(
    citycode: string,
    options: ListNetworksForCommuneOptions = {},
  ): Promise<ListNetworksForCommuneResult> {
    const communeCode = resolveCommuneInsee(citycode);
    const now = this.now();
    const year = now.getUTCFullYear();
    const previousYear = year - 1;

    const current = await this.read(communeCode, year);
    const previous = await this.read(communeCode, previousYear);
    const currentFreshEmpty =
      current !== null &&
      current.links.length === 0 &&
      isFreshEmptyYear(current.fetchedAt, now);

    if (!options.refresh) {
      // Any list already in Postgres answers at once, even an old one: the page shows it and asks
      // for a refresh in the background. In January this is last year's list, until Hub’Eau
      // publishes the new year's.
      if (current && current.links.length > 0) {
        return this.requireNetworks(
          current.links,
          "cache",
          !isFreshSync(current.fetchedAt, now),
        );
      }
      if (previous && previous.links.length > 0) {
        const settled = currentFreshEmpty && isFreshSync(previous.fetchedAt, now);
        return this.requireNetworks(previous.links, "cache", !settled);
      }
    }

    const freshCurrent = fresh(current, now);
    if (freshCurrent && freshCurrent.links.length > 0) {
      return this.requireNetworks(freshCurrent.links, "cache");
    }
    const freshPrevious = fresh(previous, now);
    if (freshCurrent && freshPrevious) {
      // This year is known empty and last year is up to date: nothing to ask Hub’Eau.
      if (freshPrevious.links.length > 0) {
        return this.requireNetworks(freshPrevious.links, "cache");
      }
      throw new Error("NO_DISTRIBUTION_NETWORK");
    }

    const fallback = () => {
      const cached = [current, previous].find((entry) => entry && entry.links.length > 0);
      return cached ? this.requireNetworks(cached.links, "cache", true) : null;
    };

    try {
      const running = this.inflight.get(communeCode);
      if (running) {
        return await running;
      }

      // Outside the shared lookup: a caller over its quota fails alone, and requests joining a
      // lookup already running do not wait on its quota.
      await options.beforeRemoteFetch?.();

      const started = this.inflight.get(communeCode);
      if (started) {
        return await started;
      }
      const pending = this.lookUp(
        communeCode,
        year,
        freshCurrent,
        freshPrevious,
        now,
      ).finally(() => {
        this.inflight.delete(communeCode);
      });
      this.inflight.set(communeCode, pending);
      return await pending;
    } catch (error) {
      // Hub’Eau down, too busy, or the quota spent: a list already in Postgres, even an old one or
      // last year's, beats an error page.
      if (error instanceof Error && error.message === "NO_DISTRIBUTION_NETWORK") {
        throw error;
      }
      const cached = fallback();
      if (cached) {
        return cached;
      }
      throw error;
    }
  }

  private async lookUp(
    communeCode: string,
    year: number,
    freshCurrent: CachedYear,
    freshPrevious: CachedYear,
    now: Date,
  ): Promise<ListNetworksForCommuneResult> {
    if (!freshCurrent) {
      const remoteCurrent = await this.gateway.listByCommune(communeCode, year);
      await this.persist(communeCode, year, remoteCurrent, now);
      if (remoteCurrent.length > 0) {
        return this.requireNetworks(remoteCurrent, "remote");
      }
    }

    if (freshPrevious && freshPrevious.links.length > 0) {
      return this.requireNetworks(freshPrevious.links, "cache");
    }
    if (!freshPrevious) {
      const previousYear = year - 1;
      const remotePrevious = await this.gateway.listByCommune(
        communeCode,
        previousYear,
      );
      await this.persist(communeCode, previousYear, remotePrevious, now);
      if (remotePrevious.length > 0) {
        return this.requireNetworks(remotePrevious, "remote");
      }
    }

    throw new Error("NO_DISTRIBUTION_NETWORK");
  }

  private async read(citycode: string, year: number): Promise<CachedYear> {
    try {
      return await this.cache.read(citycode, year);
    } catch {
      return null;
    }
  }

  private async persist(
    citycode: string,
    year: number,
    links: Links,
    fetchedAt: Date,
  ) {
    try {
      await this.cache.write({
        citycode,
        city: links[0]?.city ?? "",
        year,
        links,
        fetchedAt,
      });
    } catch {
      // Cache is an optimization; Hub’Eau results still go to the caller.
    }
  }

  private requireNetworks(
    links: Links,
    source: "cache" | "remote",
    stale = false,
  ): ListNetworksForCommuneResult {
    const grouped = groupUdiLinks(links);
    if (!grouped || grouped.networks.length === 0) {
      throw new Error("NO_DISTRIBUTION_NETWORK");
    }

    const narrowed = narrowNetworksForAddress(grouped.networks);

    return {
      commune: {
        ...grouped,
        networks: narrowed.networks,
        hiddenNonResidentialCount: narrowed.hiddenCount,
      },
      confidence: resolveNetworkConfidence(narrowed.networks.length, {
        becameUniqueAfterFilter: narrowed.hiddenCount > 0,
      }),
      source,
      stale,
    };
  }
}

/** A cached year still within its time to live: 7 days for a list, 24 hours for an empty year. */
function fresh(cached: CachedYear, now: Date): CachedYear {
  if (!cached) {
    return null;
  }
  const isFresh =
    cached.links.length === 0
      ? isFreshEmptyYear(cached.fetchedAt, now)
      : isFreshSync(cached.fetchedAt, now);
  return isFresh ? cached : null;
}
