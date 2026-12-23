import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";
import type {
  ComparisonViewModel,
  NetworkMeasurementViewModel,
  ParameterHistoryViewModel,
} from "../view-models/NetworkAnalysesViewModel";
import { alertSummaryLabel, buildFamilySummaries } from "./buildFamilySummaries";
import { buildPriorityCards } from "./buildPriorityCards";

describe("buildFamilySummaries", () => {
  it("turns a family red when any measurement exceeds any norm, naming the norms", () => {
    const families = summaries([
      measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", valueLabel: "42,0 mg/L" }),
      measurement({
        canonicalId: "nitrites",
        category: "nutrients",
        parameterLabel: "Nitrites",
        ch: cmp("exceedance"),
      }),
    ]);
    const nitrates = family(families, "nitrates");
    expect(nitrates.status).toBe("exceedance");
    expect(nitrates.exceededNorms).toEqual(["ch"]);
    expect(nitrates.statusLabel).toBe("dépasse CH");
  });

  it("lists exceeded norms in FR, UE, CH, US, OMS order", () => {
    const families = summaries([
      measurement({
        canonicalId: "lead",
        category: "metals",
        parameterLabel: "Plomb",
        who: cmp("exceedance"),
        us: cmp("exceedance"),
        fr: cmp("exceedance"),
      }),
    ]);
    const lead = family(families, "lead");
    expect(lead.exceededNorms).toEqual(["fr", "us", "who"]);
    expect(lead.statusLabel).toBe("dépasse FR, US, OMS");
  });

  it("ignores the site's strict metric", () => {
    const families = summaries([
      measurement({ canonicalId: "arsenic", category: "metals", parameterLabel: "Arsenic", strict: cmp("exceedance") }),
    ]);
    expect(family(families, "arsenic").status).toBe("compliant");
    expect(family(families, "arsenic").statusLabel).toBe("conforme");
  });

  it("is inconclusive when only below-LOQ or not comparable results exist", () => {
    const families = summaries([
      measurement({
        canonicalId: "pesticides_total",
        category: "pesticides",
        parameterLabel: "Total pesticides",
        fr: cmp("not_comparable"),
        eu: cmp("below_loq"),
      }),
    ]);
    expect(family(families, "pesticides").status).toBe("inconclusive");
    expect(family(families, "pesticides").statusLabel).toBe("non concluant");
  });

  it("has no threshold when nothing compares (null comparisons)", () => {
    const families = summaries([
      measurement({ canonicalId: "hardness", category: "organoleptic", parameterLabel: "TH", fr: null, eu: null }),
    ]);
    expect(family(families, "hardness").status).toBe("no_threshold");
    expect(family(families, "hardness").statusLabel).toBe("pas de seuil");
  });

  it("ignores comparisons of measurements that were not analysed or are not recent", () => {
    const families = summaries([
      measurement({
        canonicalId: "arsenic",
        category: "metals",
        parameterLabel: "Arsenic",
        emptyKind: "not_analysed",
        fr: cmp("exceedance"),
      }),
    ]);
    expect(family(families, "arsenic").status).toBe("no_threshold");
  });

  it("marks a family without measurements as empty", () => {
    const families = summaries([]);
    expect(families).toHaveLength(7);
    expect(family(families, "microbio").status).toBe("empty");
    expect(family(families, "microbio").statusLabel).toBe("Pas d’analyse récente");
    expect(family(families, "microbio").heroLabel).toBeNull();
  });

  it("marks every family unavailable when comparison failed", () => {
    const families = summaries(
      [measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", fr: cmp("exceedance") })],
      [],
      true,
    );
    expect(families.every((item) => item.status === "unavailable")).toBe(true);
    expect(family(families, "nitrates").statusLabel).toBe("comparaison indisponible");
    expect(alertSummaryLabel(families)).toBeNull();
  });

  it("puts French exceedances first, then other exceedances, then the card order", () => {
    const families = summaries([
      measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", ch: cmp("exceedance") }),
      measurement({ canonicalId: "ecoli", category: "microbio", parameterLabel: "E. coli", fr: cmp("exceedance") }),
      measurement({ canonicalId: "pfas20", category: "pfas", parameterLabel: "Somme PFAS-20" }),
    ]);
    expect(families.map((item) => item.id)).toEqual([
      "microbio",
      "nitrates",
      "pfas",
      "pesticides",
      "lead",
      "arsenic",
      "hardness",
    ]);
  });

  it("attaches histories to their family, even when the family has no recent measurement", () => {
    const families = summaries(
      [
        measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates" }),
        measurement({ canonicalId: "pfas20", category: "pfas", parameterLabel: "Somme PFAS-20" }),
      ],
      [history("nitrates"), history("pfas20"), history("lead"), history("unknown")],
    );
    expect(family(families, "nitrates").histories.map((item) => item.canonicalId)).toEqual(["nitrates"]);
    expect(family(families, "pfas").histories.map((item) => item.canonicalId)).toEqual(["pfas20"]);
    expect(family(families, "lead").histories.map((item) => item.canonicalId)).toEqual(["lead"]);
    expect(families.flatMap((item) => item.histories)).toHaveLength(3);
  });

  it("attaches a history by its family's known ids when the family has no recent measurement", () => {
    const families = summaries([], [history("nitrates"), history("pfas20"), history("ecoli")]);
    expect(family(families, "nitrates").histories.map((item) => item.canonicalId)).toEqual(["nitrates"]);
    expect(family(families, "pfas").histories.map((item) => item.canonicalId)).toEqual(["pfas20"]);
    expect(family(families, "microbio").histories.map((item) => item.canonicalId)).toEqual(["ecoli"]);
  });

  it("prefixes the hero value with its label only when it differs from the family title", () => {
    const families = summaries([
      measurement({
        canonicalId: "pfas20",
        category: "pfas",
        parameterLabel: "Somme PFAS-20",
        valueLabel: "0,12 µg/L",
        sampledAtShortLabel: "6 mai 2026",
      }),
      measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", valueLabel: "18,3 mg/L" }),
    ]);
    expect(family(families, "pfas").heroLabel).toBe("Somme PFAS-20 · 0,12 µg/L");
    expect(family(families, "pfas").heroDateLabel).toBe("6 mai 2026");
    expect(family(families, "nitrates").heroLabel).toBe("18,3 mg/L");
    expect(family(families, "nitrates").heroDateLabel).toBe("18 juin 2026 à 13:40");
  });

  it("shows the exceeding measurement on a red row, French exceedances first", () => {
    const families = summaries([
      measurement({ canonicalId: "pfas20", category: "pfas", parameterLabel: "Somme PFAS-20", valueLabel: "<0,01 µg/L" }),
      measurement({ canonicalId: "pfoa", category: "pfas", parameterLabel: "PFOA", valueLabel: "0,005 µg/L", us: cmp("exceedance") }),
      measurement({ canonicalId: "pfos", category: "pfas", parameterLabel: "PFOS", valueLabel: "0,2 µg/L", fr: cmp("exceedance") }),
    ]);
    expect(family(families, "pfas").heroLabel).toBe("PFOS · 0,2 µg/L");
  });

    it("has no date label when the hero has no date", () => {
    const families = summaries([
      measurement({ canonicalId: "lead", category: "metals", parameterLabel: "Plomb", sampledAtLabel: "" }),
    ]);
    expect(family(families, "lead").heroDateLabel).toBeNull();
  });

  it("keeps a measurement without canonical id and still attaches histories by known ids", () => {
    const families = summaries(
      [measurement({ canonicalId: null, category: "pfas", parameterLabel: "PFAS inconnu" })],
      [history("pfas20")],
    );
    expect(family(families, "pfas").measurements).toHaveLength(1);
    expect(family(families, "pfas").histories.map((item) => item.canonicalId)).toEqual(["pfas20"]);
  });

    it("uses the given messages", () => {
    const cards = buildPriorityCards(
      [measurement({ canonicalId: "lead", category: "metals", parameterLabel: "Lead", eu: cmp("exceedance") })],
      en,
      "en",
    );
    const families = buildFamilySummaries({ cards, histories: [], comparisonFailed: false }, en);
    expect(family(families, "lead").statusLabel).toBe("exceeds EU");
    expect(alertSummaryLabel(families, en)).toBe("1 family exceeds at least one standard: Lead (EU)");
  });
});

describe("alertSummaryLabel", () => {
  it("is null without exceedance", () => {
    expect(alertSummaryLabel(summaries([measurement({ canonicalId: "lead", category: "metals", parameterLabel: "Plomb" })]))).toBeNull();
  });

  it("summarises one or several red families in display order", () => {
    const one = summaries([
      measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", ch: cmp("exceedance") }),
    ]);
    expect(alertSummaryLabel(one)).toBe("1 famille dépasse au moins une norme : Nitrates (CH)");

    const two = summaries([
      measurement({ canonicalId: "nitrates", category: "nutrients", parameterLabel: "Nitrates", ch: cmp("exceedance") }),
      measurement({
        canonicalId: "pfas20",
        category: "pfas",
        parameterLabel: "Somme PFAS-20",
        fr: cmp("exceedance"),
        eu: cmp("exceedance"),
      }),
    ]);
    expect(alertSummaryLabel(two)).toBe(
      "2 familles dépassent au moins une norme : PFAS (FR, UE) · Nitrates (CH)",
    );
  });
});

function summaries(
  measurements: NetworkMeasurementViewModel[],
  histories: ParameterHistoryViewModel[] = [],
  comparisonFailed = false,
) {
  return buildFamilySummaries({
    cards: buildPriorityCards(measurements),
    histories,
    comparisonFailed,
  });
}

function family(families: ReturnType<typeof summaries>, id: string) {
  const found = families.find((item) => item.id === id);
  if (!found) {
    throw new Error(`missing family ${id}`);
  }
  return found;
}

function cmp(status: string): ComparisonViewModel {
  return {
    status,
    statusLabel: status,
    thresholdLabel: null,
    kindLabel: null,
    citation: null,
    sourceUrl: null,
    binding: true,
    siteMetric: false,
  };
}

function history(canonicalId: string): ParameterHistoryViewModel {
  return {
    canonicalId,
    title: canonicalId,
    unit: null,
    statsLabel: "",
    trend: "stable",
    trendLabel: "",
    warningLabels: [],
    points: [],
  };
}

function measurement(
  overrides: Partial<NetworkMeasurementViewModel>,
): NetworkMeasurementViewModel {
  return {
    parameterCode: overrides.canonicalId ?? "code",
    parameterLabel: "Paramètre",
    canonicalName: null,
    canonicalId: null,
    category: null,
    originalLabel: null,
    valueLabel: "1",
    canonicalValueLabel: null,
    converted: false,
    reconstructed: false,
    sampledAtLabel: "18 juin 2026 à 13:40",
    sourceLabel: "Hub’Eau",
    udiLabel: "033001214",
    unitLabel: null,
    emptyKind: null,
    priority: true,
    fr: cmp("compliant"),
    eu: cmp("compliant"),
    ch: null,
    us: null,
    who: null,
    strict: null,
    ...overrides,
  };
}
