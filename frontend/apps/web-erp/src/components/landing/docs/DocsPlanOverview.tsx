"use client";

import { BlueprintCell } from "@/components/landing/primitives/BlueprintGrid";
import { ScrambleLink } from "@/components/landing/primitives/ScrambleLink";
import { PLAN_OVERVIEW_TIERS } from "@/lib/docs/plans";

import { useDocsLocale } from "./DocsLocaleProvider";
import { ArrowRightIcon } from "./GuideIcons";
import { PlanTierBadge } from "./PlanTierBadge";

export function DocsPlanOverview() {
  const { locale, copy } = useDocsLocale();

  return (
    <section data-reveal="" aria-labelledby="plan-overview-heading">
      <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2
            id="plan-overview-heading"
            className="text-[#121314]"
            style={{
              fontFamily: "var(--app-font-display)",
              fontSize: "clamp(1.5rem, 2.5vw, 2.15rem)",
              fontWeight: 500,
              letterSpacing: "-0.02em",
            }}
          >
            {copy.planOverview.heading}
          </h2>
          <p className="mt-1.5 max-w-[66ch] text-[14.5px] text-[#2c3239]">
            {copy.planOverview.subtitle}
          </p>
        </div>

        <ScrambleLink
          useNextLink
          href="/#pricing"
          label={copy.planOverview.comparePricingCta}
          cursorMode="morph"
          className="inline-flex shrink-0 items-center gap-1.5 border border-[#121314]/30 bg-[#f8fcfd]/45 px-3.5 py-2 font-mono text-[11px] tracking-[0.06em] uppercase text-[#121314] transition-colors hover:bg-[#121314] hover:text-[#f8fcfd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#121314]"
        >
          <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </ScrambleLink>
      </div>

      <BlueprintCell
        borders={{ top: true, right: true, bottom: true, left: true }}
        nodes={["tl", "tr", "bl", "br"]}
        className="relative bg-[#f8fcfd]/35"
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-[#121314]/25 bg-[#121314] px-5 py-3.5 text-[#f8fcfd] sm:px-6">
          <span className="border border-[#d591fe]/55 bg-[#d591fe]/15 px-2 py-0.5 font-mono text-[10px] font-medium tracking-[0.08em] uppercase text-[#d591fe]">
            {copy.planOverview.trialBadge}
          </span>
          <p className="text-[13px] leading-snug text-[#afb8c2]">
            {copy.planOverview.trialText}
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#121314]/20 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
          {PLAN_OVERVIEW_TIERS.map((tier) => (
            <div
              key={tier.id}
              className={`flex flex-col justify-between gap-5 p-6 ${
                tier.featured ? "bg-[#d591fe]/12" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10.5px] tracking-[0.07em] uppercase text-[#2c3239]">
                      {tier.tagline[locale]}
                    </p>
                    <h3
                      className="mt-1 text-[1.25rem] font-medium leading-tight text-[#121314]"
                      style={{ fontFamily: "var(--app-font-display)" }}
                    >
                      {tier.name[locale]}
                    </h3>
                  </div>

                  <PlanTierBadge tier={tier.badgeTier} surface="light" />
                </div>

                <div className="mt-4 border-y border-dashed border-[#121314]/20 py-2.5">
                  <span className="block font-mono text-[10px] tracking-[0.07em] uppercase text-[#2c3239]">
                    {copy.planOverview.quotaLabel}
                  </span>
                  <p className="mt-0.5 font-mono text-[11.5px] font-medium leading-snug text-[#121314]">
                    {tier.quota[locale]}
                  </p>
                </div>

                <ul className="mt-4 space-y-2 text-[13.5px] leading-[1.55] text-[#121314]/90">
                  {tier.highlights[locale].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 font-mono text-[11px] font-semibold text-[#121314]"
                      >
                        +
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </BlueprintCell>
    </section>
  );
}
