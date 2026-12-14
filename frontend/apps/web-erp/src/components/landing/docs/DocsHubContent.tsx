"use client";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import { ScrambleLink } from "@/components/landing/primitives/ScrambleLink";
import type {
  AccessMatrixData,
  DocsLocale,
  GuideSearchEntry,
} from "@/lib/docs/types";

import { useDocsLocale } from "./DocsLocaleProvider";
import { DocsPlanOverview } from "./DocsPlanOverview";
import { GuideDocHeader } from "./GuideDocHeader";
import { ArrowRightIcon } from "./GuideIcons";
import { GuideRoleGrid } from "./GuideRoleGrid";
import { GuideSearchFilter } from "./GuideSearchFilter";
import { RoleAccessMatrix } from "./RoleAccessMatrix";

interface DocsHubContentProps {
  entriesByLocale: Record<DocsLocale, GuideSearchEntry[]>;
  matrixByLocale: Record<DocsLocale, AccessMatrixData | null>;
}

export function DocsHubContent({
  entriesByLocale,
  matrixByLocale,
}: DocsHubContentProps) {
  const { locale, copy } = useDocsLocale();
  const entries = entriesByLocale[locale];
  const accessMatrix = matrixByLocale[locale];

  return (
    <>
      {/* Band 1: Obsidian Black Hero & Instant Search */}
      <div
        data-scroll-theme="black"
        className="pt-28 pb-14 sm:pt-32 sm:pb-16 lg:pb-20"
      >
        <GuideDocHeader
          title={copy.hub.title}
          description={copy.hub.description}
          code={copy.hub.code}
          categoryLabel={copy.hub.categoryLabel}
          appTarget="web-erp + web-pos"
        />

        <div data-ptx-block="" className="bp-container mt-6">
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={["tl", "tr", "bl", "br"]}
            className="relative bg-[#121314]"
          >
            <div className="grid grid-cols-1 divide-y divide-[rgba(175,184,194,0.22)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Left: Primary onboarding entrypoint + direct reference shortcuts */}
              <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-5">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.08em] uppercase text-[#d591fe]">
                    {copy.hub.onboardingEyebrow}
                  </p>
                  <h2
                    className="mt-2 text-xl font-medium text-[#f8fcfd] sm:text-2xl"
                    style={{ fontFamily: "var(--app-font-display)" }}
                  >
                    {copy.hub.onboardingTitle}
                  </h2>
                  <p className="mt-2.5 text-[14px] leading-[1.65] text-[#afb8c2]">
                    {copy.hub.onboardingDescription}
                  </p>
                </div>

                <div className="space-y-3">
                  <ScrambleLink
                    useNextLink
                    href="/docs/getting-started"
                    label={copy.hub.startGuideCta}
                    dataCursorLavender="true"
                    className="bp-lavender-tile flex w-full items-center justify-between px-4 py-3 font-mono text-[12px] font-medium tracking-[0.05em] uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f8fcfd]"
                  >
                    <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </ScrambleLink>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ScrambleLink
                      useNextLink
                      href="/docs/cross-role-workflows"
                      label={copy.hub.crossRoleCta}
                      cursorMode="morph"
                      className="flex items-center justify-between border border-[rgba(175,184,194,0.28)] px-3.5 py-2.5 font-mono text-[11px] tracking-[0.05em] uppercase text-[#f8fcfd] transition-colors hover:border-[#d591fe] hover:text-[#d591fe] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
                    >
                      <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </ScrambleLink>
                    <ScrambleLink
                      useNextLink
                      href="/docs/faq"
                      label={copy.hub.faqCta}
                      cursorMode="morph"
                      className="flex items-center justify-between border border-[rgba(175,184,194,0.28)] px-3.5 py-2.5 font-mono text-[11px] tracking-[0.05em] uppercase text-[#f8fcfd] transition-colors hover:border-[#d591fe] hover:text-[#d591fe] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d591fe]"
                    >
                      <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </ScrambleLink>
                  </div>
                </div>
              </div>

              {/* Right: Client-side keyword & role search */}
              <div className="lg:col-span-7">
                <GuideSearchFilter entries={entries} />
              </div>
            </div>
          </BlueprintCell>
        </div>
      </div>

      {/* Band 2: Slate-Silver Directory & Access Matrix */}
      <div
        data-scroll-theme="neue"
        data-nav-light-zone="true"
        className="py-16 sm:py-20 lg:py-24"
      >
        <div className="bp-container space-y-16 lg:space-y-20">
          <GuideRoleGrid entries={entries} />
          <DocsPlanOverview />
          {accessMatrix ? <RoleAccessMatrix matrix={accessMatrix} /> : null}
        </div>
      </div>
    </>
  );
}
