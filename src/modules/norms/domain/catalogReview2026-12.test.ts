import { describe, expect, it } from "vitest";
import { CATALOG_REVIEWS } from "./catalogReviews";
import { FR_EU_THRESHOLDS } from "./frEuCatalog";

// Corrections from the catalog review of 2026-12-23 (official texts re-read).
// No limit value changed in FR, EU, CH, US or WHO; only the French source was wrong.
const FR_CONSOLIDATED_URL =
  "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000465574";

describe("catalog review 2026-12-23", () => {
  it("French thresholds cite annex I of the consolidated arrêté of 11 January 2007", () => {
    // The arrêté of 30 December 2022 only amends it; the old JORF link showed no content.
    const fr = FR_EU_THRESHOLDS.filter((v) => v.jurisdiction === "fr");
    expect(fr.length).toBeGreaterThan(0);
    for (const version of fr) {
      expect(version.sourceUrl, version.id).toBe(FR_CONSOLIDATED_URL);
      expect(version.citation, version.id).toContain("Arrêté du 11 janvier 2007");
      expect(version.citation, version.id).toContain("annexe I");
    }
    const review = CATALOG_REVIEWS.find((r) => r.id === "fr-eu");
    expect(review?.sourceUrl).toBe(FR_CONSOLIDATED_URL);
    for (const r of CATALOG_REVIEWS) {
      expect(r.sourceUrl).not.toContain("JORFTEXT000046879740");
    }
  });
});
