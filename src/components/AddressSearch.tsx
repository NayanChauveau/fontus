"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { AddressSuggestionDto } from "@/application/dtos/AddressDto";
import type { ListDistributionNetworksResultDto } from "@/application/dtos/DistributionNetworkDto";
import { MIN_ADDRESS_QUERY_LENGTH } from "@/application/addressQuery";
import { DistributionNetworkList } from "@/components/DistributionNetworkList";
import { useShareUrl } from "@/components/useShareUrl";
import { displayCityName } from "@/presentation/cities/formatCityName";
import { mapAddressDtoToViewModel } from "@/presentation/mappers/mapAddressDto";
import { useMessages } from "@/presentation/i18n/useLocale";
import type { AddressSuggestionViewModel } from "@/presentation/view-models/AddressViewModel";

const DEBOUNCE_MS = 300;
const SUGGEST_TIMEOUT_MS = 8_000;

type SearchStatus = "idle" | "loading" | "ready" | "unavailable";

export function AddressSearch({
  initialCommuneName,
  initialNetworks,
}: {
  initialCommuneName?: string;
  /** The networks the server read from its cache for this page's commune, if any. */
  initialNetworks?: ListDistributionNetworksResultDto | null;
} = {}) {
  const messages = useMessages();
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { citycode, networkCode, addressLabel, replaceShare } = useShareUrl();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [suggestions, setSuggestions] = useState<AddressSuggestionViewModel[]>(
    [],
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<AddressSuggestionViewModel | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [communeName, setCommuneName] = useState<string | null>(() => {
    if (citycode) {
      return displayCityName(citycode, initialCommuneName) || null;
    }
    return initialCommuneName ? displayCityName("", initialCommuneName) : null;
  });

  const selected: AddressSuggestionViewModel | null = picked
    ? picked
    : dismissed || !citycode
      ? null
      : {
          id: citycode,
          label:
            addressLabel ||
            displayCityName(citycode, communeName) ||
            citycode,
          city: displayCityName(citycode, communeName),
          citycode,
          coordinates: "",
        };
  const committed = selected !== null && query === "";

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_ADDRESS_QUERY_LENGTH) {
      return;
    }

    let cancelled = false;
    let timedOut = false;
    let fetchTimeout: number | undefined;
    const handle = window.setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("loading");
      setOpen(true);
      fetchTimeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, SUGGEST_TIMEOUT_MS);

      void (async () => {
        try {
          const response = await fetch(
            `/api/addresses/suggest?q=${encodeURIComponent(trimmed)}`,
            { signal: controller.signal },
          );
          const payload = (await response.json()) as
            | { suggestions: AddressSuggestionDto[] }
            | { error: string };

          if (!response.ok || !("suggestions" in payload)) {
            setSuggestions([]);
            setStatus("unavailable");
            setOpen(true);
            return;
          }

          setSuggestions(payload.suggestions.map(mapAddressDtoToViewModel));
          setActiveIndex(-1);
          setStatus("ready");
          setOpen(true);
        } catch (error) {
          if (isAbortError(error)) {
            if (!cancelled && timedOut) {
              setSuggestions([]);
              setStatus("unavailable");
              setOpen(true);
            }
            return;
          }
          setSuggestions([]);
          setStatus("unavailable");
          setOpen(true);
        } finally {
          window.clearTimeout(fetchTimeout);
        }
      })();
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
      window.clearTimeout(fetchTimeout);
      abortRef.current?.abort();
    };
  }, [query]);

  function selectSuggestion(suggestion: AddressSuggestionViewModel) {
    setOpen(false);
    setQuery("");
    setDismissed(false);
    setPicked(suggestion);
    setCommuneName(displayCityName(suggestion.citycode, suggestion.city));
    replaceShare({
      citycode: suggestion.citycode,
      networkCode: null,
      addressLabel: suggestion.label,
    });
  }

  function clearSelection() {
    setPicked(null);
    setDismissed(true);
    setCommuneName(null);
    setQuery("");
    setSuggestions([]);
    setStatus("idle");
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      );
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      const suggestion = suggestions[activeIndex];
      if (suggestion) {
        selectSuggestion(suggestion);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
          {messages.address.title}
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {messages.address.subtitle}
        </p>
      </div>

      <div className="relative">
        <label
          htmlFor="address-query"
          className="mb-2 block text-sm font-medium text-zinc-800 dark:text-zinc-200"
        >
          {messages.address.label}
        </label>
        <div className="relative">
          <input
            ref={inputRef}
            id="address-query"
            type="text"
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined
            }
            placeholder={messages.address.placeholder}
            value={committed ? selected.label : query}
            onChange={(event) => {
              const next = event.target.value;
              setPicked(null);
              setQuery(next);
              if (next.trim() === "") {
                setDismissed(true);
                setCommuneName(null);
                abortRef.current?.abort();
                setSuggestions([]);
                setStatus("idle");
                setOpen(false);
                return;
              }
              if (next.trim().length < MIN_ADDRESS_QUERY_LENGTH) {
                abortRef.current?.abort();
                setSuggestions([]);
                setStatus("idle");
                setOpen(false);
              }
            }}
            onKeyDown={onKeyDown}
            className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 pr-12 text-base text-zinc-950 outline-none ring-emerald-600/30 placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-3 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
          />
          {(query.length > 0 || selected) && (
            <button
              type="button"
              aria-label={messages.address.clearQuery}
              onClick={clearSelection}
              className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="size-4"
              >
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}
        </div>

        {open && (
          <ul
            id={listboxId}
            role="listbox"
            className="absolute z-10 mt-2 max-h-72 w-full overflow-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
          >
            {status === "loading" && (
              <li className="px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">
                {messages.address.searching}
              </li>
            )}
            {status === "unavailable" && (
              <li className="px-4 py-3 text-sm text-red-700 dark:text-red-400">
                {messages.address.unavailable}
              </li>
            )}
            {status === "ready" && suggestions.length === 0 && (
              <li className="px-4 py-3 text-sm text-zinc-600 dark:text-zinc-400">
                {messages.address.noResults}
              </li>
            )}
            {status === "ready" &&
              suggestions.map((suggestion, index) => (
                <li
                  key={suggestion.id}
                  id={`${listboxId}-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={`flex cursor-pointer flex-col items-start px-4 py-2.5 text-left ${
                    index === activeIndex
                      ? "bg-emerald-50 dark:bg-emerald-950/40"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  }`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    selectSuggestion(suggestion);
                  }}
                >
                  <span className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                    {suggestion.label}
                  </span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    {suggestion.city} · {suggestion.citycode}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </div>

      {committed && selected && (
        <DistributionNetworkList
          key={selected.citycode}
          citycode={selected.citycode}
          initialData={
            initialNetworks?.citycode === selected.citycode
              ? initialNetworks
              : undefined
          }
          selectedCode={networkCode}
          onSelectedCodeChange={(code) => {
            replaceShare({
              citycode: selected.citycode,
              networkCode: code,
              addressLabel: selected.label,
            });
          }}
          onCommuneLoaded={(city) => {
            setCommuneName(displayCityName(selected.citycode, city));
          }}
        />
      )}
    </div>
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
