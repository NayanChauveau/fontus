"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useMessages } from "@/presentation/i18n/useLocale";

// Long enough to read "Link copied", short enough to copy again right after.
const COPIED_FEEDBACK_MS = 2500;

type CopyState = "idle" | "copied" | "manual";

// On a phone the system share sheet is the natural way to pass a link on (and it offers "Copy").
// Desktop browsers that have one open a heavier dialog, so they copy straight away.
function shouldShare(): boolean {
  return (
    typeof navigator.share === "function" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

function isAbort(error: unknown): boolean {
  return (error as { name?: unknown } | null)?.name === "AbortError";
}

export function CopyLinkButton({ url, title }: { url: string; title?: string }) {
  const messages = useMessages();
  const fieldId = useId();
  const [state, setState] = useState<CopyState>("idle");
  const fieldRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (state === "manual") {
      fieldRef.current?.focus();
      fieldRef.current?.select();
    }
  }, [state]);

  async function handleClick() {
    if (shouldShare()) {
      try {
        await navigator.share(title ? { url, title } : { url });
        return;
      } catch (error) {
        if (isAbort(error)) {
          return;
        }
      }
    }
    try {
      // Throws when the Clipboard API is missing (old browser, non-secure page) or refused.
      await navigator.clipboard.writeText(url);
      setState("copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), COPIED_FEEDBACK_MS);
    } catch {
      setState("manual");
    }
  }

  const copied = state === "copied";

  return (
    <div className="flex min-w-0 flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={() => {
          void handleClick();
        }}
        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
          copied
            ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-300"
            : "border-zinc-300 bg-white text-zinc-700 hover:border-emerald-500 hover:text-emerald-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-emerald-600 dark:hover:text-emerald-300"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {copied ? (
            <path d="M3.5 8.5l3 3 6-7" />
          ) : (
            <>
              <path d="M6.5 9.5a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2l-.6.6" />
              <path d="M9.5 6.5a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l.6-.6" />
            </>
          )}
        </svg>
        {copied ? messages.analyses.linkCopied : messages.analyses.copyLink}
      </button>
      <span role="status" className="sr-only">
        {copied ? messages.analyses.linkCopied : ""}
      </span>
      {state === "manual" && (
        <div className="flex w-full min-w-0 flex-col gap-1 sm:w-80">
          <label htmlFor={fieldId} className="text-xs text-zinc-600 dark:text-zinc-400">
            {messages.analyses.copyLinkFallback}
          </label>
          <input
            id={fieldId}
            ref={fieldRef}
            type="text"
            readOnly
            value={url}
            className="w-full min-w-0 rounded-md border border-zinc-300 bg-white px-2 py-1 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          />
        </div>
      )}
    </div>
  );
}
