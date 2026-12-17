import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { PRICING_SECTION } from "../content/pricingContent";
import type { PricingTier } from "../content/types";
import { BlueprintCell, type BlueprintNodeSpec } from "../primitives/BlueprintGrid";
import { PlanInterestButton } from "./PlanInterestButton";
import { PricingCheckoutButton } from "./PricingCheckoutButton";

const TIER_NODES: readonly (readonly BlueprintNodeSpec[])[] = [
  [
    "tl",
    { corner: "tr", mode: "corner-tr", className: "md:hidden" },
    { corner: "tr", mode: "tee-down", className: "hidden md:grid" },
    { corner: "bl", mode: "tee-right", className: "xl:hidden" },
    { corner: "bl", mode: "corner-bl", className: "hidden xl:grid" },
    { corner: "br", mode: "tee-left", className: "md:hidden" },
    { corner: "br", mode: "cross", className: "hidden md:grid xl:hidden" },
    { corner: "br", mode: "tee-up", className: "hidden xl:grid" },
  ],
  [
    { corner: "tr", mode: "corner-tr", className: "hidden md:grid lg:hidden" },
    { corner: "tr", mode: "tee-down", className: "hidden lg:grid" },
    { corner: "bl", mode: "tee-right", className: "md:hidden" },
    { corner: "br", mode: "tee-left", className: "lg:hidden" },
    { corner: "br", mode: "cross", className: "hidden lg:grid xl:hidden" },
    { corner: "br", mode: "tee-up", className: "hidden xl:grid" },
  ],
  [
    { corner: "tr", mode: "corner-tr", className: "hidden lg:grid xl:hidden" },
    { corner: "tr", mode: "tee-down", className: "hidden xl:grid" },
    { corner: "bl", mode: "tee-right", className: "lg:hidden" },
    { corner: "br", mode: "tee-left", className: "md:hidden" },
    { corner: "br", mode: "cross", className: "hidden md:grid lg:hidden" },
    { corner: "br", mode: "corner-br", className: "hidden lg:grid xl:hidden" },
    { corner: "br", mode: "tee-up", className: "hidden xl:grid" },
  ],
  [
    { corner: "tr", mode: "tee-down", className: "hidden xl:grid" },
    { corner: "bl", mode: "tee-right", className: "md:hidden" },
    { corner: "bl", mode: "corner-bl", className: "hidden lg:grid xl:hidden" },
    { corner: "br", mode: "tee-left", className: "md:hidden" },
    { corner: "br", mode: "corner-br", className: "hidden md:grid lg:hidden" },
    { corner: "br", mode: "tee-up", className: "hidden lg:grid" },
  ],
  [
    { corner: "tr", mode: "corner-tr", className: "hidden xl:grid" },
    { corner: "bl", mode: "corner-bl", className: "lg:hidden" },
    "br",
  ],
];

export function PricingTierCard({
  tier,
  index = 0,
  billingCycle = "MONTHLY",
  priceLabel,
}: {
  tier: PricingTier;
  index?: number;
  billingCycle?: "MONTHLY" | "ANNUAL";
  priceLabel?: string | null;
}) {
  const isFeatured = Boolean(tier.featured);
  const { label, href, planInterest } = tier.cta;
  const pricingCta = isFeatured ? "featured" : "standard";
  const nodes = TIER_NODES[index] ?? TIER_NODES[4];

  const ctaClass = cn(
    "font-mono flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left text-[11px] font-medium tracking-[0.08em] uppercase transition-colors",
    isFeatured
      ? "bp-lavender-tile"
      : "border-t border-solid border-[var(--nc-border)] text-[var(--nc-strong)] hover:bg-[#d591fe] hover:text-[#121314]",
  );

  return (
    <BlueprintCell
      as="article"
      borders={{
        top: true,
        right: true,
        bottom: true,
        left: true,
      }}
      nodes={nodes}
      className={cn(
        "-mt-px -ml-px flex flex-col justify-between transition-colors",
        isFeatured && "bg-[#1a1822]",
      )}
    >
      <div className="p-5 sm:p-6">
        {/* Top Tag Row */}
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--nc-muted)] uppercase">
            {tier.tagline}
          </span>
          {isFeatured ? (
            <span className="font-mono bg-[#d591fe] px-2 py-0.5 text-[10px] font-semibold tracking-[0.1em] text-[#121314] uppercase">
              {PRICING_SECTION.mostPopular}
            </span>
          ) : null}
        </div>

        <h3 className="font-display mt-4 text-[1.75rem] leading-none font-semibold tracking-[-0.025em] text-[var(--nc-strong)]">
          {tier.name}
        </h3>

        <p className="font-mono mt-3 text-[0.8125rem] leading-[1.6] text-[var(--nc-muted)]">
          {tier.description}
        </p>

        <p className="font-mono mt-4 border-y border-solid border-[var(--nc-border)] py-2.5 text-xs font-medium tracking-[0.06em] text-[#d591fe] uppercase">
          {priceLabel || tier.billingNote}
        </p>

        <ul className="mt-5 space-y-2.5">
          {tier.checklist.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 font-mono text-[0.75rem] leading-[1.55] text-[var(--nc-fg)]"
            >
              <Check className="mt-0.5 size-3.5 shrink-0 text-[#d591fe]" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6">
        {planInterest ? (
          <PlanInterestButton
            plan={planInterest}
            label={label}
            className={ctaClass}
            dataCursorMode="link"
            dataPricingCta={pricingCta}
          />
        ) : href ? (
          <PricingCheckoutButton
            tierId={tier.id}
            fallbackHref={href}
            billingCycle={billingCycle}
            label={label}
            className={ctaClass}
            dataCursorMode="link"
            dataPricingCta={pricingCta}
          />
        ) : (
          <a
            href="#cta"
            data-cursor-mode="link"
            data-pricing-cta={pricingCta}
            className={ctaClass}
          >
            <span>{label}</span>
            <ArrowRight className="btn-arrow size-4 shrink-0" aria-hidden />
          </a>
        )}
      </div>
    </BlueprintCell>
  );
}
