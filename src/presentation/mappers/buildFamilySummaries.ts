import { fillTemplate } from "../i18n/fillTemplate";
import { fr } from "../i18n/fr";
import type { Messages } from "../i18n/messages";
import type {
  FamilyStatus,
  FamilySummaryViewModel,
  NetworkMeasurementViewModel,
  NormId,
  ParameterHistoryViewModel,
  PriorityCardId,
  PriorityCardViewModel,
} from "../view-models/NetworkAnalysesViewModel";
import { familyOfHeadlineId } from "./buildPriorityCards";

// The site's "strict" metric is the lowest of FR, EU, CH and US: counting it would repeat them.
const NORMS: readonly NormId[] = ["fr", "eu", "ch", "us", "who"];

export function buildFamilySummaries(
  input: {
    cards: PriorityCardViewModel[];
    histories: ParameterHistoryViewModel[];
    comparisonFailed: boolean;
  },
  messages: Messages = fr,
): FamilySummaryViewModel[] {
  const historiesByFamily = groupHistories(input.cards, input.histories);

  const summaries = input.cards.map((card): FamilySummaryViewModel => {
    const { status, exceededNorms } = input.comparisonFailed
      ? { status: "unavailable" as const, exceededNorms: [] }
      : resolveStatus(card);
    // A red row shows what is red: the first measurement over the French limit, else over any norm.
    const hero =
      (status === "exceedance"
        ? (card.measurements.find((measurement) => exceeds(measurement, ["fr"])) ??
          card.measurements.find((measurement) => exceeds(measurement, NORMS)))
        : undefined) ??
      card.measurements[0] ??
      null;
    return {
      id: card.id,
      title: card.title,
      status,
      exceededNorms,
      statusLabel: statusLabel(status, exceededNorms, messages),
      heroLabel: hero ? heroLabel(card.title, hero) : null,
      heroDateLabel: hero
        ? (hero.sampledAtShortLabel ?? hero.sampledAtLabel) || null
        : null,
      measurements: card.measurements,
      histories: historiesByFamily.get(card.id) ?? [],
    };
  });

  // Stable sort: French exceedances, then other exceedances, then the card order.
  return summaries
    .map((summary, index) => ({ summary, index }))
    .sort(
      (left, right) =>
        severityRank(left.summary) - severityRank(right.summary) ||
        left.index - right.index,
    )
    .map(({ summary }) => summary);
}

export function alertSummaryLabel(
  families: FamilySummaryViewModel[],
  messages: Messages = fr,
): string | null {
  const red = families.filter((family) => family.status === "exceedance");
  if (red.length === 0) {
    return null;
  }
  const list = red
    .map(
      (family) =>
        `${family.title} (${family.exceededNorms
          .map((norm) => normLabel(norm, messages))
          .join(", ")})`,
    )
    .join(" · ");
  return red.length === 1
    ? fillTemplate(messages.analyses.alertSummaryOne, { list })
    : fillTemplate(messages.analyses.alertSummaryMany, {
        count: String(red.length),
        list,
      });
}

function resolveStatus(card: PriorityCardViewModel): {
  status: FamilyStatus;
  exceededNorms: NormId[];
} {
  if (card.empty) {
    return { status: "empty", exceededNorms: [] };
  }
  const exceeded = new Set<NormId>();
  let compliant = false;
  let other = false;
  for (const measurement of card.measurements) {
    if (measurement.emptyKind) {
      continue;
    }
    for (const norm of NORMS) {
      const comparison = measurement[norm];
      if (!comparison || comparison.status === "no_threshold") {
        continue;
      }
      if (comparison.status === "exceedance") {
        exceeded.add(norm);
      } else if (comparison.status === "compliant") {
        compliant = true;
      } else {
        other = true;
      }
    }
  }
  const exceededNorms = NORMS.filter((norm) => exceeded.has(norm));
  if (exceededNorms.length > 0) {
    return { status: "exceedance", exceededNorms };
  }
  if (compliant) {
    return { status: "compliant", exceededNorms };
  }
  return { status: other ? "inconclusive" : "no_threshold", exceededNorms };
}

function exceeds(
  measurement: NetworkMeasurementViewModel,
  norms: readonly NormId[],
): boolean {
  return (
    !measurement.emptyKind &&
    norms.some((norm) => measurement[norm]?.status === "exceedance")
  );
}

function statusLabel(
  status: FamilyStatus,
  exceededNorms: NormId[],
  messages: Messages,
): string {
  switch (status) {
    case "exceedance":
      return fillTemplate(messages.analyses.familyExceeds, {
        norms: exceededNorms.map((norm) => normLabel(norm, messages)).join(", "),
      });
    case "compliant":
      return messages.analyses.compliant;
    case "inconclusive":
      return messages.analyses.familyInconclusive;
    case "no_threshold":
      return messages.analyses.noThreshold;
    case "empty":
      return messages.analyses.cardEmpty;
    case "unavailable":
      return messages.analyses.familyUnavailable;
  }
}

function normLabel(norm: NormId, messages: Messages): string {
  const labels: Record<NormId, string> = {
    fr: messages.analyses.compareFr,
    eu: messages.analyses.compareEu,
    ch: messages.analyses.compareCh,
    us: messages.analyses.compareUs,
    who: messages.analyses.compareWho,
  };
  return labels[norm];
}

function heroLabel(title: string, hero: NetworkMeasurementViewModel): string {
  return hero.parameterLabel.localeCompare(title, undefined, {
    sensitivity: "base",
  }) === 0
    ? hero.valueLabel
    : `${hero.parameterLabel} · ${hero.valueLabel}`;
}

function severityRank(family: FamilySummaryViewModel): number {
  if (family.status !== "exceedance") {
    return 2;
  }
  return family.exceededNorms.includes("fr") ? 0 : 1;
}

function groupHistories(
  cards: PriorityCardViewModel[],
  histories: ParameterHistoryViewModel[],
): Map<PriorityCardId, ParameterHistoryViewModel[]> {
  const familyOfCanonical = new Map<string, PriorityCardId>();
  for (const card of cards) {
    for (const measurement of card.measurements) {
      if (measurement.canonicalId) {
        familyOfCanonical.set(measurement.canonicalId, card.id);
      }
    }
  }
  const grouped = new Map<PriorityCardId, ParameterHistoryViewModel[]>();
  for (const history of histories) {
    const familyId =
      familyOfCanonical.get(history.canonicalId) ??
      familyOfHeadlineId(history.canonicalId);
    if (!familyId) {
      continue;
    }
    grouped.set(familyId, [...(grouped.get(familyId) ?? []), history]);
  }
  return grouped;
}
