"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  ScrambleButton,
  ScrambleSlot,
  useScrambleHover,
} from "@/components/landing/primitives/ScrambleLink";
import type { GuideSearchEntry } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ArrowRightIcon, CloseIcon, SearchIcon } from "./GuideIcons";
import { PlanTierBadge } from "./PlanTierBadge";

interface GuideSearchFilterProps {
  entries: readonly GuideSearchEntry[];
}

const SUGGESTED_TOPICS = [
  "trial",
  "3-way match",
  "pin",
  "offline",
  "cash flow",
  "stock adjustment",
  "valuation",
] as const;

function SearchMatchRow({ match }: { match: GuideSearchEntry }) {
  const { displayRef, handlePointerEnter } = useScrambleHover(
    match.categoryLabel,
  );

  return (
    <li>
      <Link
        href={`/docs/${match.slug}`}
        onPointerEnter={handlePointerEnter}
        className="scramble-link group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#1d2024] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d591fe]"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.06em] uppercase">
            <span className="text-[#d591fe]">{match.code}</span>
            <span className="text-[#afb8c2] group-hover:text-[#f8fcfd]">
              <ScrambleSlot
                label={match.categoryLabel}
                displayRef={displayRef}
              />
            </span>
            <PlanTierBadge tier={match.minPlan} surface="dark" size="xs" />
            {match.planExtras?.map((extraTier) => (
              <PlanTierBadge
                key={extraTier}
                tier={extraTier}
                surface="dark"
                size="xs"
                prefixPlus
              />
            ))}
          </div>
          <p className="mt-0.5 text-[14px] font-medium text-[#f8fcfd] group-hover:text-[#d591fe]">
            {match.title}
          </p>
          <p className="mt-0.5 line-clamp-1 text-[12.5px] text-[#afb8c2]">
            {match.summary}
          </p>
        </div>
        <ArrowRightIcon className="mt-1 h-4 w-4 shrink-0 text-[#afb8c2] transition-transform group-hover:translate-x-0.5 group-hover:text-[#d591fe]" />
      </Link>
    </li>
  );
}

export function GuideSearchFilter({ entries }: GuideSearchFilterProps) {
  const { copy } = useDocsLocale();
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const indexedEntries = useMemo(
    () =>
      entries.map((entry) => ({
        entry,
        haystack: [
          entry.code,
          entry.title,
          entry.shortTitle,
          entry.categoryLabel,
          entry.appTarget,
          entry.minPlan,
          ...(entry.planExtras ?? []),
          entry.minPlan === "all" ? "basic umkm" : "",
          entry.minPlan === "business-plus" ||
          entry.planExtras?.includes("business-plus")
            ? "business"
            : "",
          entry.planExtras?.includes("enterprise") ? "enterprise" : "",
          entry.planSummary ?? "",
          entry.summary,
          entry.audience,
          ...entry.keywords,
          ...entry.headings,
        ]
          .join(" ")
          .toLowerCase(),
      })),
    [entries]
  );

  const matches = useMemo(() => {
    if (!normalizedQuery) return [];
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);

    return indexedEntries
      .filter(({ haystack }) => terms.every((term) => haystack.includes(term)))
      .map(({ entry }) => entry)
      .slice(0, 6);
  }, [indexedEntries, normalizedQuery]);

  return (
    <div className="flex h-full flex-col justify-between gap-5 p-6 sm:p-8">
      <div>
        <label
          htmlFor="docs-search-input"
          className="block font-mono text-[11px] tracking-[0.08em] uppercase text-[#afb8c2]"
        >
          {copy.search.label}
        </label>

        <div className="relative mt-3">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#afb8c2]" />
          <input
            id="docs-search-input"
            name="docs-search"
            type="text"
            inputMode="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.search.placeholder}
            className="w-full border border-[rgba(175,184,194,0.32)] bg-[#16181b] py-3 pr-10 pl-10 text-[14px] text-[#f8fcfd] placeholder:text-[#afb8c2]/65 transition-colors focus:border-[#d591fe] focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              data-cursor-mode="morph"
              onClick={() => setQuery("")}
              aria-label={copy.search.clearAria}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 p-1 text-[#afb8c2] transition-colors hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] tracking-[0.06em] uppercase text-[#afb8c2]/75">
            {copy.search.quickTopicsLabel}
          </span>
          {SUGGESTED_TOPICS.map((topic) => (
            <ScrambleButton
              key={topic}
              label={topic}
              cursorMode="morph"
              onClick={() => setQuery(topic)}
              className="border border-[rgba(175,184,194,0.22)] px-2 py-0.5 font-mono text-[11px] text-[#afb8c2] transition-colors hover:border-[#d591fe]/60 hover:text-[#d591fe] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
            />
          ))}
        </div>
      </div>

      {normalizedQuery ? (
        <div className="border-t border-[rgba(175,184,194,0.2)] pt-4">
          {matches.length > 0 ? (
            <ul className="divide-y divide-[rgba(175,184,194,0.16)] border border-[rgba(175,184,194,0.22)] bg-[#16181b]">
              {matches.map((match) => (
                <SearchMatchRow key={match.slug} match={match} />
              ))}
            </ul>
          ) : (
            <div className="border border-dashed border-[rgba(175,184,194,0.28)] px-4 py-4 text-[13.5px] text-[#afb8c2]">
              <p>
                {copy.search.noResultsPrefix}{" "}
                <span className="font-mono text-[#f8fcfd]">
                  &ldquo;{query}&rdquo;
                </span>
                .
              </p>
              <ScrambleButton
                label={copy.search.resetButton}
                cursorMode="morph"
                onClick={() => setQuery("")}
                className="mt-2 font-mono text-[11px] tracking-[0.06em] uppercase text-[#d591fe] hover:text-[#e3b5ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
              />
            </div>
          )}
        </div>
      ) : (
        <p className="font-mono text-[11px] tracking-[0.04em] text-[#afb8c2]/80">
          {copy.search.footerBefore}
          <code className="text-[#f8fcfd]">web-erp</code>
          {copy.search.footerMiddle}
          <code className="text-[#f8fcfd]">web-pos</code>
          {copy.search.footerAfter}
        </p>
      )}
    </div>
  );
}
