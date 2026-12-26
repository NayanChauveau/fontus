import {
  latestMeasurementsByParameter,
  latestSample,
  isFreshAnalysisSync,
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
import type { AnalysesCachePort } from "../ports/AnalysesCachePort";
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
      if (cached) {
        return this.serveCached(networkCode, cached);
      }
    }

    const running = this.inflight.get(networkCode);
    if (running) {
      return running;
    }

    const now = this.now();
    const cached = await this.readCached(networkCode);
    if (cached && isFreshAnalysisSync(cached.fetchedAt, now)) {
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
    const persisted =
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
      },
    });

    return toResult(
      networkCode,
      window.dateMin,
      "remote",
      fetched.samples,
      persisted ? now : null,
    );
  }

  private serveCached(
    networkCode: string,
    cached: NonNullable<Awaited<ReturnType<AnalysesCachePort["read"]>>>,
  ): GetNetworkAnalysesResult {
    const stale = !isFreshAnalysisSync(cached.fetchedAt, this.now());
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
      cached.fetchedAt,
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
    if (samples.length === 0) {
      return false;
    }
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
    for (const months of [...ANALYSIS_WINDOW_MONTHS].reverse()) {
      try {
        const count = await this.gateway.count(
          networkCode,
          windowFromDate(now, months),
        );
        counts.push({ months, count });
        if (count > HUBEAU_ROW_SOFT_CAP) {
          break;
        }
      } catch {
        // A timed-out long window must not hide a shorter one we can fetch.
        break;
      }
    }
    const chosen = chooseAnalysisWindow(counts);
    return {
      months: chosen.months,
      dateMin: windowFromDate(now, chosen.months),
      count: chosen.count,
    };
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
