import { createHubeauLimiter, type HubeauLimits } from "./createHubeauLimiter";

/**
 * One uncached network costs about 2 window counts plus 1 to 20 pages of 1,000 rows; a commune
 * list, 1 or 2 calls. 4 in flight and 300 a minute (5 a second on average) keep the VPS a polite
 * client of a public API while serving a dozen large crawls, or many more small ones, a minute.
 * A queue of 24 waiting at most 10 s absorbs a burst; past it visitors get a 503 and retry.
 */
export const HUBEAU_LIMITS: HubeauLimits = {
  maxConcurrent: 4,
  maxQueue: 24,
  maxQueueWaitMs: 10_000,
  perMinute: 300,
  failureThreshold: 5,
  openMs: 60_000,
  timeoutMs: 8_000,
};

/** The process-wide Hub’Eau client: every gateway shares its limits. */
export const hubeauFetch = createHubeauLimiter(
  (url, init) => fetch(url, init),
  HUBEAU_LIMITS,
);
