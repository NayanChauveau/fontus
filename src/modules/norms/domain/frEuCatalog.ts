import type { ThresholdVersion } from "./ThresholdVersion";

const EU_CITATION =
  "Directive (UE) 2020/2184 du 16 décembre 2020, annexe I";
const EU_URL =
  "https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32020L2184";
// The limits are in annex I of the consolidated arrêté of 11 January 2007; the arrêté of
// 30 December 2022 (JORFTEXT000046849403) only amended it, from 1 January 2023.
const FR_CITATION =
  "Arrêté du 11 janvier 2007 relatif aux limites et références de qualité des eaux destinées à la consommation humaine, annexe I (modifié par l’arrêté du 30 décembre 2022)";
const FR_URL = "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000465574";

const EU_FROM = utc("1998-12-25");
const FR_FROM = utc("2007-01-11");
const PFAS_FROM = utc("2026-01-12");
const LEAD_10_FROM = utc("2013-12-25");
// EU: 12 January 2036 (directive 2020/2184, annex I part B). France: the arrêté keeps
// 10 µg/L (lead) and 50 µg/L (chromium) "jusqu'au 31 décembre 2035".
const TIGHTEN_2036 = utc("2036-01-12");
const TIGHTEN_2036_FR = utc("2036-01-01");
// France: the 20-PFAS limit is in force since 1 January 2023 (art. 2 of the 30 Dec 2022 arrêté);
// 2026 is the EU date and the start of French PFAS monitoring.
const PFAS_FROM_FR = utc("2023-01-01");

function utc(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

function pair(
  parameterId: string,
  unit: string,
  value: number,
  options: {
    operator?: ThresholdVersion["operator"];
    valueMax?: number | null;
    kind?: ThresholdVersion["kind"];
    binding?: boolean;
    validFromEu?: Date;
    validFromFr?: Date;
    validTo?: Date | null;
    validToFr?: Date | null;
    validToEu?: Date | null;
    suffix?: string;
  } = {},
): ThresholdVersion[] {
  const operator = options.operator ?? "lte";
  const valueMax = options.valueMax ?? null;
  const kind = options.kind ?? "legal_limit";
  const binding = options.binding ?? kind === "legal_limit";
  const validTo = options.validTo ?? null;
  const suffix = options.suffix ?? "";

  return [
    {
      id: `${parameterId}:fr${suffix}`,
      parameterId,
      jurisdiction: "fr",
      unit,
      value,
      valueMax,
      operator,
      kind,
      binding,
      validFrom: options.validFromFr ?? FR_FROM,
      validTo: options.validToFr !== undefined ? options.validToFr : validTo,
      citation: FR_CITATION,
      sourceUrl: FR_URL,
    },
    {
      id: `${parameterId}:eu${suffix}`,
      parameterId,
      jurisdiction: "eu",
      unit,
      value,
      valueMax,
      operator,
      kind,
      binding,
      validFrom: options.validFromEu ?? EU_FROM,
      validTo: options.validToEu !== undefined ? options.validToEu : validTo,
      citation: EU_CITATION,
      sourceUrl: EU_URL,
    },
  ];
}

/** Seuils FR / UE I5. Pas de PFAS individuels ni de TH : pas de limite officielle. */
export const FR_EU_THRESHOLDS: ThresholdVersion[] = [
  ...pair("pfas20", "µg/L", 0.1, {
    validFromFr: PFAS_FROM_FR,
    validFromEu: PFAS_FROM,
    suffix: ":2026",
  }),
  ...pair("nitrates", "mg/L", 50),
  ...pair("nitrites", "mg/L", 0.5),
  ...pair("lead", "µg/L", 10, {
    validFromFr: LEAD_10_FROM,
    validFromEu: LEAD_10_FROM,
    validToFr: TIGHTEN_2036_FR,
    validToEu: TIGHTEN_2036,
    suffix: ":10",
  }),
  ...pair("lead", "µg/L", 5, {
    validFromFr: TIGHTEN_2036_FR,
    validFromEu: TIGHTEN_2036,
    suffix: ":5",
  }),
  ...pair("arsenic", "µg/L", 10),
  ...pair("cadmium", "µg/L", 5),
  ...pair("chromium", "µg/L", 50, {
    validToFr: TIGHTEN_2036_FR,
    validToEu: TIGHTEN_2036,
    suffix: ":50",
  }),
  ...pair("chromium", "µg/L", 25, {
    validFromFr: TIGHTEN_2036_FR,
    validFromEu: TIGHTEN_2036,
    suffix: ":25",
  }),
  ...pair("nickel", "µg/L", 20),
  ...pair("copper", "mg/L", 2),
  ...pair("mercury", "µg/L", 1),
  ...pair("ecoli", "n/(100mL)", 0),
  ...pair("enterococci", "n/(100mL)", 0),
  ...pair("atrazine", "µg/L", 0.1),
  ...pair("pesticides_total", "µg/L", 0.5),
  ...pair("aluminium", "µg/L", 200, {
    kind: "quality_reference",
    binding: false,
  }),
  ...pair("iron", "µg/L", 200, {
    kind: "quality_reference",
    binding: false,
  }),
  ...pair("fluoride", "mg/L", 1.5),
  ...pair("boron", "mg/L", 1.5),
  ...pair("selenium", "µg/L", 20),
  ...pair("antimony", "µg/L", 10),
  ...pair("uranium", "µg/L", 30, {
    validFromFr: utc("2023-01-01"),
    validFromEu: PFAS_FROM,
    suffix: ":2026",
  }),
  ...pair("cyanide", "µg/L", 50),
  ...pair("bromate", "µg/L", 10),
  ...pair("manganese", "µg/L", 50, {
    kind: "quality_reference",
    binding: false,
  }),
  ...pair("sodium", "mg/L", 200, {
    kind: "quality_reference",
    binding: false,
  }),
  ...pair("chloride", "mg/L", 250, {
    kind: "quality_reference",
    binding: false,
  }),
  ...pair("sulfate", "mg/L", 250, {
    kind: "quality_reference",
    binding: false,
  }),
  {
    id: "ammonium:fr",
    parameterId: "ammonium",
    jurisdiction: "fr",
    unit: "mg/L",
    value: 0.1,
    valueMax: null,
    operator: "lte",
    kind: "quality_reference",
    binding: false,
    validFrom: FR_FROM,
    validTo: null,
    citation: FR_CITATION,
    sourceUrl: FR_URL,
  },
  {
    id: "ammonium:eu",
    parameterId: "ammonium",
    jurisdiction: "eu",
    unit: "mg/L",
    value: 0.5,
    valueMax: null,
    operator: "lte",
    kind: "quality_reference",
    binding: false,
    validFrom: EU_FROM,
    validTo: null,
    citation: EU_CITATION,
    sourceUrl: EU_URL,
  },
  {
    id: "barium:fr",
    parameterId: "barium",
    jurisdiction: "fr",
    unit: "mg/L",
    value: 0.7,
    valueMax: null,
    operator: "lte",
    kind: "quality_reference",
    binding: false,
    validFrom: FR_FROM,
    validTo: null,
    citation: FR_CITATION,
    sourceUrl: FR_URL,
  },
  {
    id: "chromium6:fr",
    parameterId: "chromium6",
    jurisdiction: "fr",
    unit: "µg/L",
    value: 6,
    valueMax: null,
    operator: "lte",
    kind: "legal_limit",
    binding: true,
    validFrom: utc("2023-01-01"),
    validTo: null,
    citation: FR_CITATION,
    sourceUrl: FR_URL,
  },
  {
    id: "ph:fr",
    parameterId: "ph",
    jurisdiction: "fr",
    unit: "unité pH",
    value: 6.5,
    valueMax: 9.0,
    operator: "range",
    kind: "quality_reference",
    binding: false,
    validFrom: FR_FROM,
    validTo: null,
    citation: FR_CITATION,
    sourceUrl: FR_URL,
  },
  {
    id: "ph:eu",
    parameterId: "ph",
    jurisdiction: "eu",
    unit: "unité pH",
    value: 6.5,
    valueMax: 9.5,
    operator: "range",
    kind: "quality_reference",
    binding: false,
    validFrom: EU_FROM,
    validTo: null,
    citation: EU_CITATION,
    sourceUrl: EU_URL,
  },
];
