"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  ScrambleLink,
  ScrambleSlot,
  useScrambleHover,
} from "@/components/landing/primitives/ScrambleLink";
import {
  GUIDE_CHAPTERS,
  getLocalizedGuide,
  type GuideMeta,
  type LocalizedGuideMeta,
} from "@/lib/docs/catalog";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ChevronDownIcon } from "./GuideIcons";

interface GuideSidebarNavProps {
  activeSlug: string;
}

const FOUNDATION_ITEMS = GUIDE_CHAPTERS.filter((item) => !item.isRoleGuide);
const ROLE_ITEMS = GUIDE_CHAPTERS.filter((item) => item.isRoleGuide);

function SidebarChapterItem({
  item,
  isActive,
  onNavigate,
}: {
  item: LocalizedGuideMeta;
  isActive: boolean;
  onNavigate?: () => void;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(item.code);

  return (
    <li>
      <Link
        href={`/docs/${item.slug}`}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
        onPointerEnter={handlePointerEnter}
        className={`scramble-link group flex items-center justify-between gap-2 px-3 py-2 text-[13.5px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314] ${
          isActive
            ? "bg-[#121314] font-medium text-[#f8fcfd]"
            : "text-[#121314]/85 hover:bg-[#121314]/[0.07] hover:text-[#121314]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={`tabular-nums shrink-0 font-mono text-[10px] tracking-[0.06em] uppercase ${
              isActive
                ? "text-[#d591fe]"
                : "text-[#2c3239] group-hover:text-[#121314]"
            }`}
          >
            <ScrambleSlot label={item.code} displayRef={displayRef} />
          </span>
          <span className="truncate">{item.shortTitle}</span>
        </span>

        {item.minPlan === "business-plus" ? (
          <span
            title="Business+ / Trial"
            className={`shrink-0 border px-1 py-0.5 font-mono text-[9px] uppercase ${
              isActive
                ? "border-[#d591fe]/45 text-[#d591fe]"
                : "border-[#121314]/35 bg-[#d591fe]/30 text-[#121314]"
            }`}
          >
            BIZ+
          </span>
        ) : null}

        {item.appTarget === "web-pos" ? (
          <span
            className={`shrink-0 border px-1 py-0.5 font-mono text-[9px] uppercase ${
              isActive
                ? "border-[#d591fe]/45 text-[#d591fe]"
                : "border-[#121314]/20 text-[#2c3239]"
            }`}
          >
            POS
          </span>
        ) : null}
      </Link>
    </li>
  );
}

function SidebarList({
  items,
  activeSlug,
  onNavigate,
}: {
  items: readonly LocalizedGuideMeta[];
  activeSlug: string;
  onNavigate?: () => void;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => (
        <SidebarChapterItem
          key={item.slug}
          item={item}
          isActive={item.slug === activeSlug}
          onNavigate={onNavigate}
        />
      ))}
    </ul>
  );
}

export function GuideSidebarNav({ activeSlug }: GuideSidebarNavProps) {
  const { locale, copy } = useDocsLocale();
  const [mobileOpen, setMobileOpen] = useState(false);

  const localizedActive = useMemo(() => {
    const activeChapter: GuideMeta | undefined = GUIDE_CHAPTERS.find(
      (item) => item.slug === activeSlug
    );
    return activeChapter ? getLocalizedGuide(activeChapter, locale) : undefined;
  }, [activeSlug, locale]);

  const sidebarGroups: readonly {
    heading: string;
    items: readonly LocalizedGuideMeta[];
  }[] = useMemo(
    () => [
      {
        heading: copy.sidebar.groupFoundation,
        items: FOUNDATION_ITEMS.map((item) => getLocalizedGuide(item, locale)),
      },
      {
        heading: copy.sidebar.groupRoles,
        items: ROLE_ITEMS.map((item) => getLocalizedGuide(item, locale)),
      },
    ],
    [copy.sidebar.groupFoundation, copy.sidebar.groupRoles, locale]
  );

  const navContent = (
    <div className="space-y-6">
      <ScrambleLink
        useNextLink
        href="/docs"
        label={copy.sidebar.overviewLink}
        cursorMode="morph"
        className="inline-flex w-full items-center justify-between border border-[#121314]/25 bg-[#f8fcfd]/45 px-3 py-2 font-mono text-[11px] tracking-[0.06em] uppercase text-[#121314] transition-colors hover:bg-[#121314] hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314]"
      >
        <span
          aria-hidden="true"
          className="transition-transform group-hover:translate-x-0.5"
        >
          ↗
        </span>
      </ScrambleLink>

      {sidebarGroups.map((group) => (
        <div key={group.heading}>
          <p className="mb-2 px-3 font-mono text-[10px] font-medium tracking-[0.08em] uppercase text-[#2c3239]">
            {group.heading}
          </p>
          <SidebarList
            items={group.items}
            activeSlug={activeSlug}
            onNavigate={() => setMobileOpen(false)}
          />
        </div>
      ))}
    </div>
  );

  return (
    <aside aria-label={copy.sidebar.navAria}>
      <div className="mb-6 border border-[#121314]/25 bg-[#f8fcfd]/35 lg:hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-docs-nav"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121314]"
        >
          <span className="min-w-0">
            <span className="block font-mono text-[10px] tracking-[0.07em] uppercase text-[#2c3239]">
              {copy.sidebar.mobileEyebrow}
            </span>
            <span className="mt-0.5 block truncate text-[14px] font-medium text-[#121314]">
              {localizedActive
                ? `${localizedActive.code} · ${localizedActive.shortTitle}`
                : copy.sidebar.mobileFallback}
            </span>
          </span>
          <ChevronDownIcon
            className={`h-4 w-4 shrink-0 text-[#121314] transition-transform duration-200 ${
              mobileOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <div
          id="mobile-docs-nav"
          hidden={!mobileOpen}
          className="border-t border-[#121314]/20 p-4"
        >
          {navContent}
        </div>
      </div>

      <div className="hidden lg:sticky lg:top-24 lg:block">{navContent}</div>
    </aside>
  );
}
