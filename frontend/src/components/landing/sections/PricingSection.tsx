import { PRICING_SECTION, PRICING_TIERS } from "../content/pricingContent";
import { PricingComparisonTable } from "../pricing/PricingComparisonTable";
import { PricingTierCard } from "../pricing/PricingTierCard";
import { BlueprintCell, PixelXMarker } from "../primitives/BlueprintGrid";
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
            nodes={[
              "tl",
              "tr",
              { corner: "bl", mode: "tee-right" },
              { corner: "br", mode: "tee-left" },
            ]}
            className="px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"
          >
            <h1
              id="pricing-title"
              className="font-display max-w-[16ch] text-[clamp(2.5rem,6vw,5.25rem)] leading-[0.94] font-bold tracking-[-0.035em] text-[var(--nc-strong)] uppercase"
            >
              {PRICING_SECTION.title}
            </h1>
          </BlueprintCell>

          <div className="grid md:grid-cols-2">
            <BlueprintCell
              borders={{ right: true, bottom: true, left: true }}
              nodes={[
                { corner: "bl", mode: "tee-right", className: "md:hidden" },
                {
                  corner: "bl",
                  mode: "corner-bl",
                  className: "hidden md:grid",
                },
              ]}
              className="flex flex-col justify-between p-5 sm:p-8"
            >
              <PixelXMarker
                corner="tr"
                mode="tee-down"
                className="hidden md:grid"
              />
              <PixelXMarker
                corner="br"
                mode="tee-up"
                className="hidden md:grid"
              />
              <p className="font-mono max-w-[46ch] text-[0.9375rem] leading-[1.7] text-[var(--nc-fg)]">
                {PRICING_SECTION.intro}
              </p>
              <TelemetryCadenceStrip className="mt-8" />
            </BlueprintCell>

            <BlueprintCell
              borders={{ right: true, bottom: true }}
              nodes={[{ corner: "tr", mode: "tee-left" }, "br"]}
              className="flex items-center bp-border-l p-5 sm:p-8 md:border-l-0"
            >
              <PixelXMarker corner="bl" className="md:hidden" />
              <p className="font-mono max-w-[52ch] text-xs leading-[1.75] text-[var(--nc-muted)]">
                {PRICING_SECTION.footnote}
              </p>
            </BlueprintCell>
          </div>

          <div className="mt-10 grid pt-px pl-px md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {PRICING_TIERS.map((tier, i) => (
              <PricingTierCard key={tier.id} tier={tier} index={i} />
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
            nodes={[
              "tl",
              "tr",
              { corner: "bl", mode: "tee-right" },
              { corner: "br", mode: "tee-left" },
            ]}
            className="px-5 py-7 sm:px-8 sm:py-9"
          >
            <h2
              id="pricing-matrix-title"
              className="font-display text-[clamp(1.75rem,3.6vw,3rem)] leading-none font-semibold tracking-[-0.03em] text-[var(--nc-strong)] uppercase"
            >
              {PRICING_SECTION.disclosureLabel}
            </h2>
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
