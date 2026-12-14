"use client";

import Link from "next/link";

import {
  ScrambleSlot,
  useScrambleHover,
} from "@/components/landing/primitives/ScrambleLink";
import { getLocalizedGuide, type GuideMeta } from "@/lib/docs/catalog";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ArrowLeftIcon, ArrowRightIcon } from "./GuideIcons";

interface GuidePaginationProps {
  prev: GuideMeta | null;
  next: GuideMeta | null;
}

interface PaginationCardProps {
  direction: "prev" | "next";
  href: string;
  eyebrow: string;
  title: string;
}

function PaginationCard({
  direction,
  href,
  eyebrow,
  title,
}: PaginationCardProps) {
  const { displayRef, handlePointerEnter } = useScrambleHover(eyebrow);
  const isNext = direction === "next";
  const Icon = isNext ? ArrowRightIcon : ArrowLeftIcon;
  const iconShiftClass = isNext
    ? "group-hover:translate-x-0.5"
    : "group-hover:-translate-x-0.5";

  return (
    <Link
      href={href}
      onPointerEnter={handlePointerEnter}
      className={`scramble-link group flex h-full flex-col justify-between gap-3 px-6 py-5 transition-colors hover:bg-[#121314] hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314] ${
        isNext ? "text-left sm:items-end sm:text-right" : ""
      }`}
    >
      <span className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.07em] uppercase text-[#2c3239] transition-colors group-hover:text-[#afb8c2]">
        {!isNext && (
          <Icon className={`h-3.5 w-3.5 transition-transform ${iconShiftClass}`} />
        )}
        <ScrambleSlot label={eyebrow} displayRef={displayRef} />
        {isNext && (
          <Icon className={`h-3.5 w-3.5 transition-transform ${iconShiftClass}`} />
        )}
      </span>
      <span
        className="text-base font-medium leading-snug text-[#121314] transition-colors group-hover:text-[#f8fcfd]"
        style={{ fontFamily: "var(--app-font-display)" }}
      >
        {title}
      </span>
    </Link>
  );
}

export function GuidePagination({ prev, next }: GuidePaginationProps) {
  const { locale, copy } = useDocsLocale();
  if (!prev && !next) return null;

  const localizedPrev = prev ? getLocalizedGuide(prev, locale) : null;
  const localizedNext = next ? getLocalizedGuide(next, locale) : null;

  return (
    <nav
      aria-label={copy.pagination.navAria}
      className="mt-14 grid grid-cols-1 border border-[#121314]/25 bg-[#f8fcfd]/25 sm:grid-cols-2"
    >
      <div className="border-b border-[#121314]/20 sm:border-r sm:border-b-0">
        {localizedPrev ? (
          <PaginationCard
            direction="prev"
            href={`/docs/${localizedPrev.slug}`}
            eyebrow={`${copy.pagination.prevPrefix} · ${localizedPrev.code}`}
            title={localizedPrev.shortTitle}
          />
        ) : (
          <PaginationCard
            direction="prev"
            href="/docs"
            eyebrow={copy.pagination.mainIndexEyebrow}
            title={copy.pagination.mainIndexTitle}
          />
        )}
      </div>

      <div>
        {localizedNext ? (
          <PaginationCard
            direction="next"
            href={`/docs/${localizedNext.slug}`}
            eyebrow={`${copy.pagination.nextPrefix} · ${localizedNext.code}`}
            title={localizedNext.shortTitle}
          />
        ) : (
          <PaginationCard
            direction="next"
            href="/docs"
            eyebrow={copy.pagination.finishedEyebrow}
            title={copy.pagination.finishedTitle}
          />
        )}
      </div>
    </nav>
  );
}
