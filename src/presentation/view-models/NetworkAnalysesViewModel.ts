export type SourceRefViewModel = {
  id: string;
  label: string;
  href: string | null;
  kindLabel: string;
};

export type ComparisonViewModel = {
  status: string;
  statusLabel: string;
  thresholdLabel: string | null;
  kindLabel: string | null;
  citation: string | null;
  sourceUrl: string | null;
  binding: boolean;
  siteMetric: boolean;
};

export type NetworkMeasurementViewModel = {
  parameterCode: string;
  parameterLabel: string;
  canonicalName: string | null;
  canonicalId: string | null;
  category: string | null;
  originalLabel: string | null;
  valueLabel: string;
  canonicalValueLabel: string | null;
  converted: boolean;
  reconstructed: boolean;
  sampledAtLabel: string;
  /** Date only, medium style ("18 juin 2026"); the summary rows use it. */
  sampledAtShortLabel?: string;
  sourceLabel: string;
  udiLabel: string;
  unitLabel: string | null;
  emptyKind: "not_analysed" | "no_recent" | null;
  priority: boolean;
  fr: ComparisonViewModel | null;
  eu: ComparisonViewModel | null;
  ch: ComparisonViewModel | null;
  us: ComparisonViewModel | null;
  who: ComparisonViewModel | null;
  strict: ComparisonViewModel | null;
};

export type PriorityCardId =
  | "pfas"
  | "nitrates"
  | "pesticides"
  | "lead"
  | "arsenic"
  | "microbio"
  | "hardness";

export type PriorityCardViewModel = {
  id: PriorityCardId;
  title: string;
  empty: boolean;
  measurements: NetworkMeasurementViewModel[];
};

export type ParameterHistoryViewModel = {
  canonicalId: string;
  title: string;
  unit: string | null;
  statsLabel: string;
  trend: string;
  trendLabel: string;
  warningLabels: string[];
  points: Array<{
    sampledAtLabel: string;
    valueLabel: string;
    y: number | null;
  }>;
};

export type NormId = "fr" | "eu" | "ch" | "us" | "who";

export type FamilyStatus =
  | "exceedance"
  | "compliant"
  | "inconclusive"
  | "no_threshold"
  | "empty"
  | "unavailable";

export type FamilySummaryViewModel = {
  id: PriorityCardId;
  title: string;
  status: FamilyStatus;
  exceededNorms: NormId[];
  statusLabel: string;
  heroLabel: string | null;
  heroDateLabel: string | null;
  measurements: NetworkMeasurementViewModel[];
  histories: ParameterHistoryViewModel[];
};

export type NetworkAnalysesViewModel = {
  networkCode: string;
  sampledAtLabel: string | null;
  conclusion: string | null;
  bannerTone: "ok" | "alert" | "neutral";
  limitesBactLabel: string | null;
  limitesPcLabel: string | null;
  officialNote: string;
  cardsCampaignNote: string;
  comparisonFailed: boolean;
  perParameterDateNote: string;
  reconstructedSumNote: string | null;
  disclaimer: string;
  sourceLabel: string;
  windowFromLabel: string | null;
  parameterHistories: ParameterHistoryViewModel[];
  priorityCards: PriorityCardViewModel[];
  familySummaries: FamilySummaryViewModel[];
  alertSummaryLabel: string | null;
  priorityMeasurements: NetworkMeasurementViewModel[];
  otherMeasurements: NetworkMeasurementViewModel[];
  exhaustiveMeasurements: NetworkMeasurementViewModel[];
  sources: SourceRefViewModel[];
};
