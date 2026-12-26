import type { AnalysisSample } from "../../domain/Analysis";

export type CachedNetworkAnalyses = {
  networkCode: string;
  samples: AnalysisSample[];
  fetchedAt: Date;
  windowFrom: string;
};

/** What identifies a cached snapshot: it changes whenever the snapshot is rewritten. */
export type CachedAnalysesVersion = {
  fetchedAt: Date;
  windowFrom: string;
};

export type AnalysesCachePort = {
  read(networkCode: string): Promise<CachedNetworkAnalyses | null>;
  /** The version of the cached snapshot, without reading its samples. */
  readVersion(networkCode: string): Promise<CachedAnalysesVersion | null>;
  write(input: {
    networkCode: string;
    samples: AnalysisSample[];
    fetchedAt: Date;
    windowFrom: string;
  }): Promise<void>;
};
