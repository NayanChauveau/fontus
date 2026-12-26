import { ANALYSIS_CACHE_TTL_MS } from "@/modules/analyses/domain/Analysis";

/** A browser rechecks a fresh answer after an hour at most. */
const BROWSER_MAX_AGE_S = 3_600;
/** A shared cache (a CDN in front of the site) keeps it a day at most. */
const SHARED_MAX_AGE_S = 86_400;
/** Then it may serve its copy while it fetches a new one, for an hour at most. */
const STALE_WHILE_REVALIDATE_S = 3_600;

export type QualityCacheInput = {
  /** When the Postgres cache saved the snapshot; null if it did not. */
  fetchedAt?: string | null;
  stale?: boolean;
  degraded?: boolean;
  refresh?: boolean;
};

/**
 * Cache-Control for an analyses answer, in step with the 7-day Postgres cache: no copy outlives
 * the snapshot's freshness, so the page still sees `stale` on time and asks for a refresh. A
 * stale answer is revalidated each time (cheap: ETag and the in-memory answer). A refresh, a
 * fallback (a dictionary or comparison step failed) or an unsaved answer is never kept.
 */
export function qualityCacheControl(input: QualityCacheInput, now: Date): string {
  if (input.refresh) {
    return "private, no-store";
  }
  if (input.degraded || !input.fetchedAt) {
    return "no-store";
  }
  const fetchedAt = new Date(input.fetchedAt).getTime();
  const freshForS = Math.floor(
    (fetchedAt + ANALYSIS_CACHE_TTL_MS - now.getTime()) / 1_000,
  );
  if (input.stale || !Number.isFinite(freshForS) || freshForS <= 0) {
    return "public, no-cache";
  }
  const maxAge = Math.min(BROWSER_MAX_AGE_S, freshForS);
  const sharedMaxAge = Math.min(SHARED_MAX_AGE_S, freshForS);
  const grace = Math.min(STALE_WHILE_REVALIDATE_S, freshForS - sharedMaxAge);
  const directives = [
    "public",
    `max-age=${maxAge}`,
    `s-maxage=${sharedMaxAge}`,
  ];
  if (grace > 0) {
    directives.push(`stale-while-revalidate=${grace}`);
  }
  return directives.join(", ");
}
