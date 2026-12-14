"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import {
  ScrambleButton,
  ScrambleSlot,
  useScrambleHover,
} from "@/components/landing/primitives/ScrambleLink";
import {
  GUIDE_CATEGORY_FILTERS,
  type GuideCategoryId,
} from "@/lib/docs/catalog";
import type { GuideSearchEntry } from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ArrowRightIcon } from "./GuideIcons";
import { PlanTierBadge } from "./PlanTierBadge";

interface GuideRoleGridProps {
  entries: readonly GuideSearchEntry[];
}

const ROLE_CATEGORY_IDS = new Set<string>([
  "all",
  "leadership",
  "branch-operations",
  "pos-cashier",
]);

const ROLE_CATEGORY_FILTERS = GUIDE_CATEGORY_FILTERS.filter((filter) =>
  ROLE_CATEGORY_IDS.has(filter.id)
);

function SpotlightGuideCard({
  guide,
  hasMobileDivider,
  openGuideLabel,
  minUnit,
}: {
  guide: GuideSearchEntry;
  hasMobileDivider: boolean;
  openGuideLabel: string;
  minUnit: string;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(openGuideLabel);

  return (
    <Link
      href={`/docs/${guide.slug}`}
      onPointerEnter={handlePointerEnter}
      className={`scramble-link group flex flex-col justify-between gap-5 p-6 transition-colors hover:bg-[#121314] hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121314] ${
        hasMobileDivider ? "border-b border-[#121314]/20 md:border-b-0" : ""
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tracking-[0.07em] uppercase">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tabular-nums border border-[#121314]/30 px-2 py-0.5 text-[#121314] transition-colors group-hover:border-[#d591fe]/50 group-hover:text-[#d591fe]">
              {guide.code}
            </span>
            <PlanTierBadge
              tier={guide.minPlan}
              surface="light"
              size="xs"
              hoverInvert
            />
            {guide.planExtras?.map((extraTier) => (
              <PlanTierBadge
                key={extraTier}
                tier={extraTier}
                surface="light"
                size="xs"
                prefixPlus
                hoverInvert
              />
            ))}
          </div>
          <span className="text-[#2c3239] transition-colors group-hover:text-[#afb8c2]">
            ~{guide.readingMinutes} {minUnit}
          </span>
        </div>

        <h3
          className="mt-4 text-[1.15rem] font-medium leading-snug text-[#121314] transition-colors group-hover:text-[#f8fcfd]"
          style={{ fontFamily: "var(--app-font-display)" }}
        >
          {guide.title}
        </h3>

        <p className="mt-2.5 text-[14px] leading-[1.6] text-[#2c3239] transition-colors group-hover:text-[#afb8c2]">
          {guide.summary}
        </p>
      </div>

      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.06em] uppercase text-[#121314] transition-colors group-hover:text-[#d591fe]">
        <ScrambleSlot label={openGuideLabel} displayRef={displayRef} />
        <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function RoleDirectoryCard({
  role,
  isRightCol,
  isLastRow,
  rolePrefix,
  readCta,
}: {
  role: GuideSearchEntry;
  isRightCol: boolean;
  isLastRow: boolean;
  rolePrefix: string;
  readCta: string;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(readCta);

  return (
    <Link
      href={`/docs/${role.slug}`}
      onPointerEnter={handlePointerEnter}
      className={`scramble-link group flex flex-col justify-between gap-5 p-6 transition-colors hover:bg-[#121314] hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121314] sm:p-7 ${
        isRightCol ? "md:border-l md:border-[#121314]/20" : ""
      } ${!isLastRow ? "md:border-b md:border-[#121314]/20" : ""}`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="tabular-nums font-mono text-[11px] font-medium tracking-[0.08em] uppercase text-[#2c3239] transition-colors group-hover:text-[#d591fe]">
            {rolePrefix} {role.code}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <PlanTierBadge
              tier={role.minPlan}
              surface="light"
              size="xs"
              hoverInvert
            />
            {role.planExtras?.map((extraTier) => (
              <PlanTierBadge
                key={extraTier}
                tier={extraTier}
                surface="light"
                size="xs"
                prefixPlus
                hoverInvert
              />
            ))}
            <span className="border border-[#121314]/25 px-2 py-0.5 font-mono text-[10px] tracking-[0.06em] uppercase text-[#121314] transition-colors group-hover:border-[#d591fe]/45 group-hover:text-[#d591fe]">
              {role.appTarget}
            </span>
          </div>
        </div>

        <h3
          className="mt-3.5 text-[1.25rem] font-medium leading-tight text-[#121314] transition-colors group-hover:text-[#f8fcfd]"
          style={{ fontFamily: "var(--app-font-display)" }}
        >
          {role.title}
        </h3>

        <p className="mt-2.5 text-[14px] leading-[1.6] text-[#121314]/85 transition-colors group-hover:text-[#f8fcfd]/90">
          {role.summary}
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-dashed border-[#121314]/20 pt-3.5 transition-colors group-hover:border-[#afb8c2]/25">
        <p className="max-w-[38ch] text-[12.5px] leading-snug text-[#2c3239] transition-colors group-hover:text-[#afb8c2]">
          {role.audience}
        </p>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] tracking-[0.06em] uppercase text-[#121314] transition-colors group-hover:text-[#d591fe]">
          <ScrambleSlot label={readCta} displayRef={displayRef} />
          <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export function GuideRoleGrid({ entries }: GuideRoleGridProps) {
  const { locale, copy } = useDocsLocale();
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | GuideCategoryId
  >("all");

  const spotlightGuides = useMemo(
    () => entries.filter((entry) => !entry.isRoleGuide),
    [entries]
  );
  const roleGuides = useMemo(
    () => entries.filter((entry) => entry.isRoleGuide),
    [entries]
  );
  const visibleRoles = useMemo(
    () =>
      selectedCategory === "all"
        ? roleGuides
        : roleGuides.filter((entry) => entry.category === selectedCategory),
    [roleGuides, selectedCategory]
  );

  return (
    <div className="space-y-12">
      <div>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2
            className="text-[#121314]"
            style={{
              fontFamily: "var(--app-font-display)",
              fontSize: "clamp(1.35rem, 2.2vw, 1.8rem)",
              fontWeight: 500,
              letterSpacing: "-0.02em",
            }}
          >
            {copy.roleGrid.spotlightHeading}
          </h2>
          <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-[#2c3239]">
            {copy.roleGrid.spotlightEyebrow}
          </span>
        </div>

        <div className="grid grid-cols-1 border border-[#121314]/25 bg-[#f8fcfd]/35 md:grid-cols-3 md:divide-x md:divide-[#121314]/20">
          {spotlightGuides.map((guide, idx) => (
            <SpotlightGuideCard
              key={guide.slug}
              guide={guide}
              hasMobileDivider={idx < spotlightGuides.length - 1}
              openGuideLabel={copy.roleGrid.openGuide}
              minUnit={copy.roleGrid.minUnit}
            />
          ))}
        </div>
      </div>

      <div data-reveal="">
        <div className="mb-5 flex flex-col gap-4 border-b border-[#121314]/20 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h2
              className="text-[#121314]"
              style={{
                fontFamily: "var(--app-font-display)",
                fontSize: "clamp(1.5rem, 2.5vw, 2.15rem)",
                fontWeight: 500,
                letterSpacing: "-0.02em",
              }}
            >
              {copy.roleGrid.directoryHeading}
            </h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#2c3239]">
              {copy.roleGrid.directorySubtitle}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={copy.roleGrid.filterAria}
            className="flex flex-wrap gap-1.5"
          >
            {ROLE_CATEGORY_FILTERS.map((filter) => {
              const isSelected = selectedCategory === filter.id;
              const tabLabel =
                filter.id === "all"
                  ? copy.roleGrid.allRolesLabel
                  : filter.label[locale];
              return (
                <ScrambleButton
                  key={filter.id}
                  role="tab"
                  aria-selected={isSelected}
                  label={tabLabel}
                  cursorMode="morph"
                  onClick={() => setSelectedCategory(filter.id)}
                  className={`border px-3 py-1.5 font-mono text-[11px] tracking-[0.05em] uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314] ${
                    isSelected
                      ? "border-[#121314] bg-[#121314] text-[#f8fcfd]"
                      : "border-[#121314]/25 bg-[#f8fcfd]/35 text-[#121314] hover:bg-[#121314]/[0.08]"
                  }`}
                />
              );
            })}
          </div>
        </div>

        <BlueprintCell
          borders={{ top: true, right: true, bottom: true, left: true }}
          nodes={["tl", "tr", "bl", "br"]}
          className="relative bg-[#f8fcfd]/25"
        >
          <div className="grid grid-cols-1 divide-y divide-[#121314]/20 md:grid-cols-2 md:divide-y-0">
            {visibleRoles.map((role, index) => {
              const isLastRow =
                visibleRoles.length % 2 === 0
                  ? index >= visibleRoles.length - 2
                  : index === visibleRoles.length - 1;

              return (
                <RoleDirectoryCard
                  key={role.slug}
                  role={role}
                  isRightCol={index % 2 === 1}
                  isLastRow={isLastRow}
                  rolePrefix={copy.roleGrid.rolePrefix}
                  readCta={copy.roleGrid.readCta}
                />
              );
            })}
          </div>
        </BlueprintCell>
      </div>
    </div>
  );
}
