import { PRICING_SECTION, PRICING_TIERS } from "../content/pricingContent";
import { PricingComparisonTable } from "../pricing/PricingComparisonTable";
import { PricingTierCard } from "../pricing/PricingTierCard";
import { BlueprintCell } from "../primitives/BlueprintGrid";
import { TelemetryCadenceStrip } from "../primitives/BlueprintSchematics";

/**
 * Subscription plans & 9-parameter blueprint comparison matrix for the dedicated /pricing route
 * styled after north.cloud/pricing (Obsidian Black tiers + Slate-Silver comparison matrix).
 */
export function PricingSection() {
  return (
    <div id="pricing">
      {/* Obsidian Black Pricing Hero & 5-Tier Blueprint Grid */}
      <section
        data-scroll-theme="black"
        aria-labelledby="pricing-title"
        className="pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-36 lg:pb-24"
      >
        <div className="bp-container">
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={["tl", "tr", "bl", "br"]}
            className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"
          >
            <p className="font-mono text-xs tracking-[0.14em] text-[#d591fe] uppercase">
              00 // PRICING &amp; BRANCH LICENSING
            </p>
            <h1
              id="pricing-title"
              className="font-display mt-4 max-w-[16ch] text-[clamp(2.5rem,6vw,5.25rem)] leading-[0.94] font-semibold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
            >
              {PRICING_SECTION.title}
            </h1>
          </BlueprintCell>

          <div className="grid md:grid-cols-2">
            <BlueprintCell
              borders={{ right: true, bottom: true, left: true }}
              nodes={["bl"]}
              className="flex flex-col justify-between p-5 sm:p-8"
            >
              <p className="font-mono max-w-[46ch] text-[0.9375rem] leading-[1.7] text-[var(--nc-fg)]">
                {PRICING_SECTION.intro}
              </p>
              <TelemetryCadenceStrip className="mt-8" />
            </BlueprintCell>

            <BlueprintCell
              borders={{ right: true, bottom: true }}
              nodes={["tr", "br"]}
              className="flex items-center border-l bp-border-l p-5 sm:p-8 md:border-l-0"
            >
              <p className="font-mono max-w-[52ch] text-xs leading-[1.75] text-[var(--nc-muted)]">
                {PRICING_SECTION.footnote}
              </p>
            </BlueprintCell>
          </div>

          <div className="mt-10 grid pt-px pl-px md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PRICING_TIERS.map((tier, i) => (
              <PricingTierCard
                key={tier.id}
                tier={tier}
                index={i}
                isFirstCol={i === 0}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Slate-Silver 9-Parameter Comparison Matrix */}
      <section
        data-scroll-theme="neue"
        data-nav-light-zone
        aria-labelledby="pricing-matrix-title"
        className="py-16 sm:py-20 lg:py-24"
      >
        <div className="bp-container">
          <BlueprintCell
            borders={{ top: true, right: true, bottom: true, left: true }}
            nodes={["tl", "tr", "bl", "br"]}
            className="px-5 py-7 sm:px-8 sm:py-9"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="font-mono text-xs tracking-[0.14em] text-[var(--nc-muted)] uppercase">
                  SPECIFICATION MATRIX // 9 PARAMETERS
                </p>
                <h2
                  id="pricing-matrix-title"
                  className="font-display mt-2 text-[clamp(1.75rem,3.6vw,3rem)] leading-none font-semibold tracking-[-0.03em] text-[var(--nc-strong)] uppercase"
                >
                  {PRICING_SECTION.disclosureLabel}
                </h2>
              </div>
              <span className="font-mono text-xs text-[var(--nc-muted)]">
                All plans · PostgreSQL RLS + 72h Offline POS
              </span>
            </div>
          </BlueprintCell>

          <BlueprintCell
            borders={{ right: true, bottom: true, left: true }}
            nodes={["bl", "br"]}
          >
            <PricingComparisonTable />
          </BlueprintCell>
        </div>
      </section>
    </div>
  );
}
