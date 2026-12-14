"use client";

import { useEffect, useMemo, useState } from "react";

import type { DocHeading } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ChevronDownIcon } from "./GuideIcons";

interface GuideTocRailProps {
  headings: readonly DocHeading[];
  variant?: "inline" | "rail";
}

export function GuideTocRail({
  headings,
  variant = "rail",
}: GuideTocRailProps) {
  const { copy } = useDocsLocale();
  const topSections = useMemo(
    () => headings.filter((heading) => heading.level === 2),
    [headings]
  );
  const [observedId, setObservedId] = useState<string>(
    topSections[0]?.id ?? ""
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeId = topSections.some((h) => h.id === observedId)
    ? observedId
    : (topSections[0]?.id ?? "");

  useEffect(() => {
    if (topSections.length === 0) return;

    const elements = topSections
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setObservedId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-18% 0px -68% 0px",
        threshold: 0,
      }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [topSections]);

  if (topSections.length === 0) return null;

  const listMarkup = (onSelect?: () => void) => (
    <ul className="space-y-1">
      {topSections.map((heading) => {
        const isActive = heading.id === activeId;
        return (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={onSelect}
              className={`block border-l py-1 pl-3 text-[13px] leading-[1.4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314] ${
                isActive
                  ? "border-[#121314] font-medium text-[#121314]"
                  : "border-[#121314]/20 text-[#2c3239] hover:border-[#121314]/60 hover:text-[#121314]"
              }`}
            >
              {heading.text}
            </a>
          </li>
        );
      })}
    </ul>
  );

  if (variant === "inline") {
    return (
      <div className="mb-8 border border-[#121314]/25 bg-[#f8fcfd]/30 xl:hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="compact-toc-list"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left font-mono text-[11px] tracking-[0.07em] uppercase text-[#121314] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121314]"
        >
          <span>
            {copy.toc.inlineTitle} ({topSections.length})
          </span>
          <ChevronDownIcon
            className={`h-4 w-4 transition-transform duration-200 ${
              mobileOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        <div
          id="compact-toc-list"
          hidden={!mobileOpen}
          className="border-t border-[#121314]/15 px-4 py-3"
        >
          {listMarkup(() => setMobileOpen(false))}
        </div>
      </div>
    );
  }

  return (
    <aside aria-label={copy.toc.railAria} className="hidden xl:block">
      <div className="sticky top-24">
        <p className="mb-3 font-mono text-[10px] font-medium tracking-[0.08em] uppercase text-[#2c3239]">
          {copy.toc.railTitle}
        </p>
        {listMarkup()}
      </div>
    </aside>
  );
}
