import { HUBEAU_ROW_HARD_CAP } from "./Analysis";

export const ANALYSIS_WINDOW_MONTHS = [36, 24, 18, 12, 6] as const;

export function windowFromDate(now: Date, months: number): string {
  const from = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate()),
  );
  return from.toISOString().slice(0, 10);
}

/**
 * The longest counted window whose count is under the hard cap (20 pages, the
 * crawl's own bound in GetNetworkAnalyses). Counting stops at the first window
 * over the soft cap, so the window kept is at most one step past 10 000 rows:
 * a 12-month window would drop yearly parameters (arsenic, PFAS, lead,
 * pesticides) sampled just over a year ago. Past the hard cap, the shortest
 * window, which the crawl cuts at 20 pages.
 */
export function chooseAnalysisWindow(
  counts: ReadonlyArray<{ months: number; count: number }>,
): { months: number; count: number } {
  const longestUnder = (cap: number) =>
    counts
      .filter((entry) => entry.count <= cap)
      .sort((left, right) => right.months - left.months)[0];

  return (
    longestUnder(HUBEAU_ROW_HARD_CAP) ??
    counts[counts.length - 1] ?? { months: 6, count: 0 }
  );
}
