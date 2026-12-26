"use client";

import { useState } from "react";
import { fillTemplate } from "@/presentation/i18n/fillTemplate";
import { useMessages } from "@/presentation/i18n/useLocale";
import type {
  ComparisonViewModel,
  FamilyStatus,
  FamilySummaryViewModel,
  NetworkAnalysesViewModel,
  NetworkMeasurementViewModel,
  ParameterHistoryViewModel,
  SourceRefViewModel,
} from "@/presentation/view-models/NetworkAnalysesViewModel";

// Last points drawn under a red family, enough to read a recent trend without opening it.
const RECENT_POINTS = 20;
// Fewer numeric values than this and the mini chart would mislead: a sentence replaces it.
const MIN_CHART_POINTS = 3;

export function NetworkAnalysesResults({
  viewModel,
}: {
  viewModel: NetworkAnalysesViewModel;
}) {
  const messages = useMessages();
  const isEmpty =
    viewModel.priorityMeasurements.length === 0 &&
    viewModel.otherMeasurements.length === 0;

  return (
    <div className="mt-3 flex min-w-0 max-w-full flex-col gap-4 overflow-x-hidden">
      <VerdictBanner viewModel={viewModel} />

      {viewModel.comparisonFailed && (
        <p className="text-sm text-amber-800 dark:text-amber-300">
          {messages.analyses.compareFailed}
        </p>
      )}

      {isEmpty && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{messages.analyses.empty}</p>
      )}

      <section>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
          {messages.analyses.familiesTitle}
        </h4>
        {viewModel.alertSummaryLabel && (
          <p
            role="status"
            className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          >
            {viewModel.alertSummaryLabel}
          </p>
        )}
        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          {viewModel.familySummaries.map((family) => (
            <FamilyRow
              key={family.id}
              family={family}
              comparisonFailed={viewModel.comparisonFailed}
              windowFromLabel={viewModel.windowFromLabel}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{messages.analyses.familyLegend}</p>
      </section>

      {!viewModel.comparisonFailed && (
        <Disclosure
          title={messages.analyses.allAnalysesTitle}
          hint={String(viewModel.exhaustiveMeasurements.length)}
        >
          <MeasurementTable
            measurements={viewModel.exhaustiveMeasurements}
            provenance
          />
        </Disclosure>
      )}

      <Disclosure title={messages.analyses.moreTitle}>
        <div className="space-y-2">
          {viewModel.reconstructedSumNote && (
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {viewModel.reconstructedSumNote}
            </p>
          )}
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{messages.analyses.noThresholdNote}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{messages.analyses.whoNote}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{messages.analyses.strictNote}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{viewModel.disclaimer}</p>
          <SourcesList sources={viewModel.sources} />
        </div>
      </Disclosure>
    </div>
  );
}

function VerdictBanner({
  viewModel,
}: {
  viewModel: NetworkAnalysesViewModel;
}) {
  const messages = useMessages();
  const tone =
    viewModel.bannerTone === "alert"
      ? "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40"
      : viewModel.bannerTone === "ok"
        ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40"
        : "border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/40";
  const kicker =
    viewModel.bannerTone === "alert"
      ? "text-red-800 dark:text-red-300"
      : viewModel.bannerTone === "ok"
        ? "text-emerald-800 dark:text-emerald-300"
        : "text-zinc-600 dark:text-zinc-400";
  const pill =
    viewModel.bannerTone === "alert"
      ? { status: "exceedance" as const, label: messages.analyses.verdictNonCompliant }
      : viewModel.bannerTone === "ok"
        ? { status: "compliant" as const, label: messages.analyses.verdictCompliant }
        : { status: "no_threshold" as const, label: messages.analyses.verdictUnknown };

  return (
    <div className={`rounded-lg border px-4 py-3 ${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-xs font-medium uppercase tracking-wide ${kicker}`}>
          {messages.analyses.verdictKicker}
        </p>
        <StatusPill status={pill.status} label={pill.label} />
      </div>
      <p className="mt-1 text-sm font-medium text-zinc-950 dark:text-zinc-50">
        {viewModel.conclusion ?? messages.analyses.noConclusion}
      </p>
      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
        {viewModel.sampledAtLabel &&
          `${messages.analyses.sampledAt} ${viewModel.sampledAtLabel} · `}
        {messages.analyses.source} : {viewModel.sourceLabel}
      </p>
      <details className="group/notes mt-2">
        <summary className="cursor-pointer text-xs text-zinc-600 dark:text-zinc-400">
          {messages.analyses.notesTitle}
        </summary>
        <div className="mt-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
          {viewModel.limitesBactLabel && (
            <p>
              {messages.analyses.limitesBact} : {viewModel.limitesBactLabel}
            </p>
          )}
          {viewModel.limitesPcLabel && (
            <p>
              {messages.analyses.limitesPc} : {viewModel.limitesPcLabel}
            </p>
          )}
          <p>{viewModel.officialNote}</p>
          <p className="text-zinc-600 dark:text-zinc-400">{viewModel.perParameterDateNote}</p>
          <p className="text-zinc-600 dark:text-zinc-400">{viewModel.cardsCampaignNote}</p>
        </div>
      </details>
    </div>
  );
}

function StatusPill({
  status,
  label,
}: {
  status: FamilyStatus;
  label: string;
}) {
  const tone =
    status === "exceedance"
      ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      : status === "compliant"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
        : "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300";
  const dot =
    status === "exceedance" || status === "compliant"
      ? "bg-current"
      : "border border-current";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

function FamilyRow({
  family,
  comparisonFailed,
  windowFromLabel,
}: {
  family: FamilySummaryViewModel;
  comparisonFailed: boolean;
  windowFromLabel: string | null;
}) {
  const messages = useMessages();
  const red = family.status === "exceedance";
  const chartHistory = red
    ? family.histories.find((history) => numericValues(history).length >= MIN_CHART_POINTS)
    : undefined;

  return (
    <details
      className={`group border-t border-zinc-200 first:border-t-0 dark:border-zinc-800 ${
        red ? "bg-red-50/70 dark:bg-red-950/20" : ""
      }`}
    >
      <summary className="cursor-pointer list-none px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 [&::-webkit-details-marker]:hidden">
        <span className="grid items-center gap-x-3 gap-y-0.5 [grid-template-areas:'name_name_chev''value_value_chev''pill_date_chev'] [grid-template-columns:auto_minmax(0,1fr)_1rem] sm:[grid-template-areas:'name_value_pill_date_chev'] sm:[grid-template-columns:8.5rem_minmax(0,1fr)_12.5rem_7.5rem_1rem]">
          <span className="text-sm font-medium text-zinc-950 [grid-area:name] dark:text-zinc-50">
            {family.title}
          </span>
          <span className="min-w-0 font-mono text-[13px] break-words text-zinc-700 [grid-area:value] sm:truncate dark:text-zinc-300">
            {family.heroLabel ?? "—"}
          </span>
          <span className="mt-1 justify-self-start [grid-area:pill] sm:mt-0">
            <StatusPill status={family.status} label={family.statusLabel} />
          </span>
          <span className="mt-1 text-xs text-zinc-600 [grid-area:date] sm:mt-0 sm:justify-self-end dark:text-zinc-400">
            {family.heroDateLabel ?? ""}
          </span>
          <span
            aria-hidden="true"
            className="text-zinc-400 transition-transform [grid-area:chev] group-open:rotate-90"
          >
            ▸
          </span>
        </span>
        {red && chartHistory && (
          <span className="mt-2 block text-red-700 dark:text-red-400">
            <HistorySparkline history={chartHistory} recent compact />
            <span className="block text-[11px] text-zinc-600 dark:text-zinc-400">
              {fillTemplate(messages.analyses.familyRecentPoints, {
                count: String(
                  Math.min(RECENT_POINTS, numericValues(chartHistory).length),
                ),
              })}{" "}
              · {chartHistory.title}
            </span>
          </span>
        )}
        {red && !chartHistory && (
          <span className="mt-1 block text-[11px] text-zinc-600 dark:text-zinc-400">
            {messages.analyses.familyNotEnoughPoints}
          </span>
        )}
      </summary>
      <div className="space-y-3 border-t border-dashed border-zinc-200 px-4 pt-2 pb-4 dark:border-zinc-800">
        {family.measurements.length === 0 ? (
          <>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{messages.analyses.cardEmpty}</p>
            {family.id === "hardness" && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {messages.analyses.hardnessEmptyNote}
              </p>
            )}
          </>
        ) : comparisonFailed ? (
          <ul className="space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
            {family.measurements.map((measurement) => (
              <li key={measurement.parameterCode}>
                {measurement.parameterLabel}
                {" · "}
                <span className="font-mono">{measurement.valueLabel}</span>
              </li>
            ))}
          </ul>
        ) : (
          <MeasurementTable measurements={family.measurements} />
        )}
        {family.histories.map((history) => (
          <FamilyHistory
            key={history.canonicalId}
            history={history}
            windowFromLabel={windowFromLabel}
          />
        ))}
      </div>
    </details>
  );
}

function FamilyHistory({
  history,
  windowFromLabel,
}: {
  history: ParameterHistoryViewModel;
  windowFromLabel: string | null;
}) {
  const messages = useMessages();
  return (
    <article className="rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-800">
      <h5 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
        {messages.analyses.historyTitle} · {history.title}
      </h5>
      {windowFromLabel && (
        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
          {messages.analyses.historyWindow} {windowFromLabel}
        </p>
      )}
      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{history.statsLabel}</p>
      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
        {history.trendLabel}
      </p>
      {history.warningLabels.map((warning) => (
        <p key={warning} className="mt-1 text-xs text-amber-800 dark:text-amber-300">
          {warning}
        </p>
      ))}
      <div className="text-emerald-700 dark:text-emerald-400">
        <HistorySparkline history={history} />
      </div>
      <ol className="mt-3 max-h-40 space-y-1 overflow-auto text-xs text-zinc-600 dark:text-zinc-400">
        {history.points.map((point, index) => (
          <li key={`${history.canonicalId}-${index}`}>
            <span className="text-zinc-600 dark:text-zinc-400">{point.sampledAtLabel}</span>
            {" · "}
            <span className="font-mono">{point.valueLabel}</span>
          </li>
        ))}
      </ol>
    </article>
  );
}

function Disclosure({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <details className="group rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-zinc-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 dark:text-zinc-50 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="flex items-center gap-2 text-xs font-normal text-zinc-600 dark:text-zinc-400">
          {hint}
          <span aria-hidden="true" className="transition-transform group-open:rotate-90">
            ▸
          </span>
        </span>
      </summary>
      <div className="min-w-0 border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
        {children}
      </div>
    </details>
  );
}

function numericValues(history: ParameterHistoryViewModel): number[] {
  return history.points
    .map((point) => point.y)
    .filter((value): value is number => value !== null && Number.isFinite(value));
}

function HistorySparkline({
  history,
  recent = false,
  compact = false,
}: {
  history: ParameterHistoryViewModel;
  recent?: boolean;
  compact?: boolean;
}) {
  const messages = useMessages();
  const all = numericValues(history);
  const values = recent ? all.slice(-RECENT_POINTS) : all;
  if (values.length < 2) {
    return null;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const width = compact ? 480 : 240;
  const height = compact ? 40 : 56;
  const pad = 4;
  const coords = values.map((value, index) => {
    const x = pad + (index / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((value - min) / span) * (height - pad * 2);
    return { x, y };
  });
  const last = coords[coords.length - 1];

  return (
    <svg
      {...(compact
        ? { "aria-hidden": true }
        : {
            role: "img",
            "aria-label": `${messages.analyses.historyChart} ${history.title}`,
          })}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={compact ? "mt-1 block h-10 w-full" : "mt-3 h-14 w-full"}
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        points={coords.map(({ x, y }) => `${x},${y}`).join(" ")}
      />
      {compact && last && <circle cx={last.x} cy={last.y} r="3" fill="currentColor" />}
    </svg>
  );
}

function MeasurementTable({
  measurements,
  provenance = false,
}: {
  measurements: NetworkMeasurementViewModel[];
  provenance?: boolean;
}) {
  const messages = useMessages();
  return (
    <div className="min-w-0 max-w-full">
      <ul className="divide-y divide-zinc-100 overflow-x-hidden lg:hidden dark:divide-zinc-800">
        {measurements.map((measurement) => (
          <MobileMeasurementItem
            key={measurement.parameterCode}
            measurement={measurement}
          />
        ))}
      </ul>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[64rem] text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs text-zinc-600 dark:text-zinc-400 dark:border-zinc-800">
              <th className="py-2 pr-3 font-medium">{messages.analyses.parameter}</th>
              <th className="py-2 pr-3 font-medium">{messages.analyses.value}</th>
              {provenance && (
                <th className="py-2 pr-3 font-medium">{messages.analyses.unit}</th>
              )}
              <th className="py-2 pr-3 font-medium">{messages.analyses.compareFr}</th>
              <th className="py-2 pr-3 font-medium">{messages.analyses.compareEu}</th>
              <th className="py-2 pr-3 font-medium">{messages.analyses.compareCh}</th>
              <th className="py-2 pr-3 font-medium">{messages.analyses.compareUs}</th>
              <th className="py-2 pr-3 font-medium" title={messages.analyses.whoNote}>
                {messages.analyses.compareWho}
              </th>
              <th
                className="py-2 pr-3 font-medium"
                title={messages.analyses.strictNote}
              >
                {messages.analyses.compareStrict}
              </th>
              <th className="py-2 pr-3 font-medium">{messages.analyses.date}</th>
              {provenance && (
                <th className="py-2 pr-3 font-medium">{messages.analyses.udi}</th>
              )}
              <th className="py-2 font-medium">{messages.analyses.source}</th>
            </tr>
          </thead>
          <tbody>
            {measurements.map((measurement) => (
              <DesktopMeasurementRow
                key={measurement.parameterCode}
                measurement={measurement}
                provenance={provenance}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MobileMeasurementItem({
  measurement,
}: {
  measurement: NetworkMeasurementViewModel;
}) {
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const comparison = measurement.fr;
  const label = mobileSummaryLabel(comparison, messages);
  const tone =
    comparison?.status === "exceedance"
      ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
      : comparison?.status === "compliant"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
        : "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300";

  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${measurement.parameterLabel} : ${label}`}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 w-full min-w-0 items-start justify-between gap-2 py-2.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-snug break-words text-zinc-950 dark:text-zinc-50">
            {measurement.parameterLabel}
          </p>
          <p
            className={`mt-0.5 text-[12px] leading-snug break-all ${
              measurement.emptyKind
                ? "text-zinc-600"
                : "font-mono text-zinc-800 dark:text-zinc-200"
            }`}
          >
            {measurement.valueLabel}
          </p>
          {measurement.reconstructed && (
            <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
              {messages.analyses.reconstructed}
            </p>
          )}
        </div>
        <span
          aria-hidden="true"
          className={`inline-flex min-h-11 min-w-[6.75rem] shrink-0 items-center justify-center rounded-full border px-3 text-[12px] font-medium ${tone}`}
        >
          {label}
        </span>
      </button>
      {open && (
        <div className="mt-2 min-w-0 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950">
          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
            {messages.analyses.mobileCompareDetails}
          </p>
          {compareBreakdown(measurement, messages).map((item) => (
            <div key={item.label} className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">{item.label}</p>
              <div className="text-xs break-words text-zinc-600 dark:text-zinc-400">
                <ComparisonCell comparison={item.comparison} />
              </div>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

function DesktopMeasurementRow({
  measurement,
  provenance,
}: {
  measurement: NetworkMeasurementViewModel;
  provenance: boolean;
}) {
  const messages = useMessages();

  return (
    <tr className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
      <td className="py-2 pr-3 text-zinc-950 dark:text-zinc-50">
        <p>{measurement.parameterLabel}</p>
        {measurement.canonicalId && (
          <p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
            {messages.analyses.dictionaryId} {measurement.canonicalId}
          </p>
        )}
        {measurement.originalLabel && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{measurement.originalLabel}</p>
        )}
      </td>
      <td className="py-2 pr-3 font-mono text-zinc-800 dark:text-zinc-200">
        <p
          className={
            measurement.emptyKind ? "font-sans text-zinc-600 dark:text-zinc-400" : undefined
          }
        >
          {measurement.valueLabel}
        </p>
        {measurement.reconstructed && (
          <p
            className="font-sans text-[11px] text-zinc-600 dark:text-zinc-400"
            title={messages.analyses.reconstructedSumNote}
          >
            {messages.analyses.reconstructed}
          </p>
        )}
      </td>
      {provenance && (
        <td className="py-2 pr-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
          {measurement.unitLabel ?? "—"}
        </td>
      )}
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.fr} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.eu} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.ch} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.us} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.who} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        <ComparisonCell comparison={measurement.strict} />
      </td>
      <td className="py-2 pr-3 text-xs text-zinc-600 dark:text-zinc-400">
        {measurement.sampledAtLabel || "—"}
      </td>
      {provenance && (
        <td className="py-2 pr-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
          {measurement.udiLabel}
        </td>
      )}
      <td className="py-2 text-xs text-zinc-600 dark:text-zinc-400">
        {measurement.sourceLabel || "—"}
      </td>
    </tr>
  );
}

function mobileSummaryLabel(
  comparison: ComparisonViewModel | null,
  messages: ReturnType<typeof useMessages>,
): string {
  if (!comparison || comparison.status === "no_threshold") {
    return messages.analyses.noThreshold;
  }
  if (comparison.status === "exceedance") {
    return messages.analyses.mobileNonCompliant;
  }
  if (comparison.status === "compliant") {
    return messages.analyses.compliant;
  }
  return comparison.statusLabel;
}

function compareBreakdown(
  measurement: NetworkMeasurementViewModel,
  messages: ReturnType<typeof useMessages>,
): Array<{ label: string; comparison: ComparisonViewModel | null }> {
  return [
    { label: messages.analyses.compareFr, comparison: measurement.fr },
    { label: messages.analyses.compareEu, comparison: measurement.eu },
    { label: messages.analyses.compareCh, comparison: measurement.ch },
    { label: messages.analyses.compareUs, comparison: measurement.us },
    { label: messages.analyses.compareWho, comparison: measurement.who },
    { label: messages.analyses.compareStrict, comparison: measurement.strict },
  ];
}

function ComparisonCell({
  comparison,
}: {
  comparison: ComparisonViewModel | null;
}) {
  const messages = useMessages();
  if (!comparison || comparison.status === "no_threshold") {
    return (
      <span title={comparison?.citation ?? messages.analyses.noThreshold}>—</span>
    );
  }

  return (
    <div title={comparison.citation ?? undefined}>
      <p
        className={
          comparison.siteMetric
            ? comparison.status === "exceedance"
              ? "font-medium text-amber-800 dark:text-amber-300"
              : "text-zinc-700 dark:text-zinc-300"
            : comparison.status === "exceedance"
              ? "font-medium text-red-700 dark:text-red-400"
              : comparison.status === "compliant"
                ? "font-medium text-emerald-700 dark:text-emerald-400"
                : "text-zinc-600 dark:text-zinc-400"
        }
      >
        {comparison.statusLabel}
      </p>
      {comparison.thresholdLabel && (
        <p className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
          {comparison.thresholdLabel}
        </p>
      )}
      {comparison.kindLabel && (
        <p className="text-[11px] text-zinc-600 dark:text-zinc-400">{comparison.kindLabel}</p>
      )}
    </div>
  );
}

function SourcesList({ sources }: { sources: SourceRefViewModel[] }) {
  const messages = useMessages();
  return (
    <section>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
        {messages.analyses.sourcesTitle}
      </h4>
      <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
        {sources.map((source) => (
          <li key={source.id}>
            <span className="text-zinc-600 dark:text-zinc-400">{source.kindLabel}</span>
            {" · "}
            {source.href ? (
              <a
                href={source.href}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-800 underline decoration-emerald-800/40 underline-offset-2 dark:text-emerald-300"
              >
                {source.label}
              </a>
            ) : (
              source.label
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
