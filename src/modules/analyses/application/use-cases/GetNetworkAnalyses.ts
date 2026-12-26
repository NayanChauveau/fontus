import {
  latestMeasurementsByParameter,
  latestSample,
  isFreshAnalysisSync,
  EMPTY_ANALYSIS_CACHE_TTL_MS,
  HUBEAU_ROW_HARD_CAP,
  HUBEAU_ROW_SOFT_CAP,
  type AnalysisSample,
  type ParameterSnapshot,
} from "../../domain/Analysis";
import { extractHistorySnapshots } from "../../domain/extractHistorySnapshots";
import {
  ANALYSIS_WINDOW_MONTHS,
  chooseAnalysisWindow,
  windowFromDate,
} from "../../domain/chooseAnalysisWindow";
import type {
  AnalysesCachePort,
  CachedNetworkAnalyses,
} from "../ports/AnalysesCachePort";
import {
  emptyDisImport,
  type DisImportPort,
} from "../ports/DisImportPort";
import type { ResultatsDisGatewayPort } from "../ports/ResultatsDisGatewayPort";

/**
 * Bound on one crawl: 20 pages of 1 000 rows, i.e. HUBEAU_ROW_HARD_CAP. Hub’Eau
 * can announce far more rows than a network has and keep offering a next
 * page; the crawl stops here whatever `count` and `next` say.
 */
const MAX_PAGES = 20;

/** A failed window count is asked once more before the window is given up. */
const COUNT_ATTEMPTS = 2;

export type AnalysesErrorReporter = {
  report(event: {
    level: "info" | "error";
    scope: "analyses";
    event: string;
    cause?: unknown;
    context?: Record<string, string | number | boolean | null | undefined>;
  }): void;
};

export type GetNetworkAnalysesOptions = {
  refresh?: boolean;
  /**
   * Awaited once, just before this request makes Hub’Eau work (no usable
   * cache): the caller's quota. If it throws, nothing is fetched and the error
   * reaches the caller. A response from the cache, or one joining a fetch
   * already running, never calls it.
   */
  beforeRemoteFetch?: () => Promise<void>;
};

export type GetNetworkAnalysesResult = {
  networkCode: string;
  windowFrom: string;
  source: "cache" | "remote" | "import";
  stale?: boolean;
  /** When the snapshot served was written to the cache; null if it was not. */
  fetchedAt: string | null;
  latestSample: AnalysisSample | null;
  latestMeasurements: ParameterSnapshot[];
  historySnapshots: ParameterSnapshot[];
};

export type NetworkAnalysesCacheVersion = {
  fetchedAt: string;
  windowFrom: string;
  stale: boolean;
};

export class GetNetworkAnalyses {
  private readonly inflight = new Map<string, Promise<GetNetworkAnalysesResult>>();

  constructor(
    private readonly gateway: ResultatsDisGatewayPort,
    private readonly cache: AnalysesCachePort,
    private readonly now: () => Date = () => new Date(),
    private readonly reporter: AnalysesErrorReporter = { report() {} },
    private readonly disImport: DisImportPort = emptyDisImport,
  ) {}

  async execute(
    networkCode: string,
    options: GetNetworkAnalysesOptions = {},
  ): Promise<GetNetworkAnalysesResult> {
    if (!options.refresh) {
      const cached = await this.readCached(networkCode);
      if (cached && (cached.samples.length > 0 || isFreshCache(cached, this.now()))) {
        return this.serveCached(networkCode, cached);
      }
    }

    const running = this.inflight.get(networkCode);
    if (running) {
      return running;
    }

    const now = this.now();
    const cached = await this.readCached(networkCode);
    if (cached && isFreshCache(cached, now)) {
      return this.serveCached(networkCode, cached);
    }

    // Outside the shared promise: a caller over its quota fails alone, and
    // requests joining a fetch already running do not wait on its quota.
    await options.beforeRemoteFetch?.();

    const started = this.inflight.get(networkCode);
    if (started) {
      return started;
    }

    const pending = this.load(networkCode, now).finally(() => {
      this.inflight.delete(networkCode);
    });
    this.inflight.set(networkCode, pending);
    return pending;
  }

  /**
   * The version of the cached snapshot (one small read, no samples): lets a caller reuse what it
   * already built from that snapshot. Null when there is none or it cannot be read.
   */
  async cacheVersion(
    networkCode: string,
  ): Promise<NetworkAnalysesCacheVersion | null> {
    try {
      const version = await this.cache.readVersion(networkCode);
      if (!version) {
        return null;
      }
      return {
        fetchedAt: version.fetchedAt.toISOString(),
        windowFrom: version.windowFrom,
        stale: !isFreshAnalysisSync(version.fetchedAt, this.now()),
      };
    } catch (error) {
      this.reporter.report({
        level: "error",
        scope: "analyses",
        event: "cache_version_failed",
        cause: error,
        context: { networkCode },
      });
      return null;
    }
  }

  private async load(
    networkCode: string,
    now: Date,
  ): Promise<GetNetworkAnalysesResult> {
    const window = await this.resolveWindow(networkCode, now);
    if (window.count > HUBEAU_ROW_HARD_CAP) {
      const imported = await this.tryImport(networkCode, window.dateMin);
      if (imported) {
        const persisted = await this.persist(
          networkCode,
          imported,
          window.dateMin,
          now,
        );
        this.reporter.report({
          level: "info",
          scope: "analyses",
          event: "dis_import",
          context: {
            networkCode,
            windowFrom: window.dateMin,
            sampleCount: imported.length,
          },
        });
        return toResult(
          networkCode,
          window.dateMin,
          "import",
          imported,
          persisted ? now : null,
        );
      }
    }

    const fetched = await this.fetchAllPages(networkCode, window.dateMin);
    // A crawl cut by the page cap is cached too: the next visit would only get
    // the same pages again. A crawl cut by an error is not, so it is retried.
    // Nor is a window shortened by a count that failed: it may hide yearly parameters (PFAS,
    // pesticides, lead), so it is served but the next visit tries the full window again. (The
    // DIS import above needs no such check: it only runs when every window counted is too big.)
    const persisted =
      !window.degraded &&
      (fetched.complete || fetched.truncated) &&
      (await this.persist(networkCode, fetched.samples, window.dateMin, now));

    this.reporter.report({
      level: "info",
      scope: "analyses",
      event: "hubeau_fetch",
      context: {
        networkCode,
        windowFrom: window.dateMin,
        sampleCount: fetched.samples.length,
        complete: fetched.complete,
        truncated: fetched.truncated,
        degraded: window.degraded,
      },
    });

    return toResult(
      networkCode,
      window.dateMin,
      "remote",
      fetched.samples,
      // An empty snapshot is cached for an hour only: no browser or CDN may keep it longer.
      persisted && fetched.samples.length > 0 ? now : null,
    );
  }

  private serveCached(
    networkCode: string,
    cached: CachedNetworkAnalyses,
  ): GetNetworkAnalysesResult {
    const stale = !isFreshCache(cached, this.now());
    this.reporter.report({
      level: "info",
      scope: "analyses",
      event: stale ? "cache_stale" : "cache_hit",
      context: { networkCode },
    });
    return toResult(
      networkCode,
      cached.windowFrom,
      "cache",
      cached.samples,
      cached.samples.length > 0 ? cached.fetchedAt : null,
      stale,
    );
  }

  private async readCached(networkCode: string) {
    try {
      return await this.cache.read(networkCode);
    } catch (error) {
      this.reporter.report({
        level: "error",
        scope: "analyses",
        event: "cache_read_failed",
        cause: error,
        context: { networkCode },
      });
      return null;
    }
  }

  private async persist(
    networkCode: string,
    samples: AnalysisSample[],
    windowFrom: string,
    fetchedAt: Date,
  ): Promise<boolean> {
    try {
      await this.cache.write({
        networkCode,
        samples,
        windowFrom,
        fetchedAt,
      });
      return true;
    } catch (error) {
      this.reporter.report({
        level: "error",
        scope: "analyses",
        event: "cache_write_failed",
        cause: error,
        context: { networkCode },
      });
      return false;
    }
  }

  private async resolveWindow(networkCode: string, now: Date) {
    const counts: Array<{ months: number; count: number }> = [];
    let degraded = false;
    for (const months of [...ANALYSIS_WINDOW_MONTHS].reverse()) {
      const count = await this.countWithRetry(networkCode, windowFromDate(now, months));
      if (count === null) {
        // A timed-out long window must not hide a shorter one we can fetch, but the shorter
        // window is then only a stopgap.
        degraded = true;
        break;
      }
      counts.push({ months, count });
      if (count > HUBEAU_ROW_SOFT_CAP) {
        break;
      }
    }
    const chosen = chooseAnalysisWindow(counts);
    return {
      months: chosen.months,
      dateMin: windowFromDate(now, chosen.months),
      count: chosen.count,
      degraded,
    };
  }

  /** The count of one window, asked twice at most; null if both attempts fail. */
  private async countWithRetry(
    networkCode: string,
    dateMin: string,
  ): Promise<number | null> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.gateway.count(networkCode, dateMin);
      } catch (error) {
        if (attempt >= COUNT_ATTEMPTS) {
          this.reporter.report({
            level: "error",
            scope: "analyses",
            event: "hubeau_count_failed",
            cause: error,
            context: { networkCode, dateMin, attempts: attempt },
          });
          return null;
        }
      }
    }
  }

  private async tryImport(networkCode: string, dateMin: string) {
    try {
      const samples = await this.disImport.listByNetwork(networkCode, dateMin);
      return samples.length > 0 ? samples : null;
    } catch (error) {
      this.reporter.report({
        level: "error",
        scope: "analyses",
        event: "dis_import_failed",
        cause: error,
        context: { networkCode },
      });
      return null;
    }
  }

  private async fetchAllPages(
    networkCode: string,
    dateMin: string,
  ): Promise<{
    samples: AnalysisSample[];
    complete: boolean;
    truncated: boolean;
  }> {
    const merged = new Map<string, AnalysisSample>();
    let next: string | undefined;
    let page = 0;
    try {
      for (; page < MAX_PAGES; page += 1) {
        const result = await this.gateway.listPage(networkCode, dateMin, next);
        mergeSamples(merged, result.samples);
        if (!result.next) {
          return { samples: [...merged.values()], complete: true, truncated: false };
        }
        next = result.next;
      }
      return { samples: [...merged.values()], complete: false, truncated: true };
    } catch (error) {
      if (merged.size === 0) {
        throw error;
      }
      this.reporter.report({
        level: "error",
        scope: "analyses",
        event: "hubeau_page_failed",
        cause: error,
        context: { networkCode, pagesFetched: page },
      });
      return { samples: [...merged.values()], complete: false, truncated: false };
    }
  }
}

/** Fresh for 7 days, or for an hour when the network had no sample. */
function isFreshCache(cached: CachedNetworkAnalyses, now: Date): boolean {
  return isFreshAnalysisSync(
    cached.fetchedAt,
    now,
    cached.samples.length > 0 ? undefined : EMPTY_ANALYSIS_CACHE_TTL_MS,
  );
}

function toResult(
  networkCode: string,
  windowFrom: string,
  source: "cache" | "remote" | "import",
  samples: AnalysisSample[],
  fetchedAt: Date | null,
  stale = false,
): GetNetworkAnalysesResult {
  return {
    networkCode,
    windowFrom,
    source,
    stale,
    fetchedAt: fetchedAt ? fetchedAt.toISOString() : null,
    latestSample: latestSample(samples),
    latestMeasurements: latestMeasurementsByParameter(samples),
    historySnapshots: extractHistorySnapshots(samples),
  };
}

function mergeSamples(
  into: Map<string, AnalysisSample>,
  incoming: AnalysisSample[],
) {
  for (const sample of incoming) {
    const existing = into.get(sample.code);
    if (!existing) {
      into.set(sample.code, sample);
      continue;
    }
    for (const measurement of sample.measurements) {
      if (
        !existing.measurements.some(
          (item) => item.parameterCode === measurement.parameterCode,
        )
      ) {
        existing.measurements.push(measurement);
      }
    }
  }
}
