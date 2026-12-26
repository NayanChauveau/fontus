"use client";

import { CopyLinkButton } from "@/components/CopyLinkButton";
import { LoadingStatus } from "@/components/LoadingStatus";
import { useNetworkQuality } from "@/components/useNetworkQuality";
import { NetworkAnalysesResults } from "@/components/NetworkAnalysesResults";
import { useMessages } from "@/presentation/i18n/useLocale";

export function NetworkAnalyses({
  networkCode,
  shareUrl,
}: {
  networkCode: string;
  shareUrl?: string;
}) {
  const messages = useMessages();
  const { status, viewModel, revalidating, hubeauBusy, retry } =
    useNetworkQuality(networkCode);

  return (
    <section
      aria-busy={status === "loading" || revalidating}
      aria-live="polite"
      className="min-w-0 overflow-x-hidden rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          {messages.analyses.title}
        </h3>
        {shareUrl && <CopyLinkButton url={shareUrl} />}
      </div>
      {revalidating && (
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">{messages.analyses.updating}</p>
      )}

      {status === "loading" && (
        <LoadingStatus
          label={messages.analyses.loading}
          hint={messages.analyses.loadingHint}
          skeleton
        />
      )}

      {status === "unavailable" && (
        <div className="mt-3 flex flex-col items-start gap-2">
          <p className="text-sm text-red-700 dark:text-red-400">
            {hubeauBusy ? messages.errors.hubeauBusy : messages.analyses.unavailable}
          </p>
          <button
            type="button"
            onClick={retry}
            className="text-sm text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400"
          >
            {messages.errors.retry}
          </button>
        </div>
      )}

      {status === "ready" && viewModel && (
        <NetworkAnalysesResults viewModel={viewModel} />
      )}
    </section>
  );
}
