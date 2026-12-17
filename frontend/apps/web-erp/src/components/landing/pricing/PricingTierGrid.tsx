"use client";

import type { PublicPlanDto } from "@japra/api-contract";
import { useEffect, useState } from "react";
import { fetchPublicPlanCatalog } from "@/lib/workspace/client/billingClient";
import { formatIdr } from "@/lib/workspace/formatters";
import { PRICING_TIERS } from "../content/pricingContent";
import { PricingTierCard } from "./PricingTierCard";

export function PricingTierGrid() {
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [plans, setPlans] = useState<PublicPlanDto[]>([]);
  const [annualDiscountPct, setAnnualDiscountPct] = useState(15);

  useEffect(() => {
    let active = true;
    void fetchPublicPlanCatalog()
      .then((res) => {
        if (!active || !res.ok || !res.data?.plans) return;
        setPlans(res.data.plans);
        if (typeof res.data.annual_discount_pct === "number") {
          setAnnualDiscountPct(res.data.annual_discount_pct);
        }
      })
      .catch(() => {
        // Keep static fallback display on public site if API is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const planByCode = new Map(plans.map((p) => [p.code.toUpperCase(), p]));

  return (
    <div className="mt-10 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Billing cycle"
          className="inline-flex border border-solid border-[var(--nc-border)] bg-[#141518] p-1 font-mono text-[11px] uppercase"
        >
          <button
            type="button"
            onClick={() => setBillingCycle("MONTHLY")}
            className={`px-3.5 py-1.5 transition ${
              billingCycle === "MONTHLY"
                ? "bg-[#d591fe] font-semibold text-[#121314]"
                : "text-[var(--nc-muted)] hover:text-[var(--nc-strong)]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("ANNUAL")}
            className={`px-3.5 py-1.5 transition ${
              billingCycle === "ANNUAL"
                ? "bg-[#d591fe] font-semibold text-[#121314]"
                : "text-[var(--nc-muted)] hover:text-[var(--nc-strong)]"
            }`}
          >
            Annual (Save {annualDiscountPct}%)
          </button>
        </div>

        <p className="font-mono text-[11px] tracking-[0.06em] text-[var(--nc-muted)] uppercase">
          Self-serve Xendit checkout · +11% VAT (PPN)
        </p>
      </div>

      <div className="grid pt-px pl-px md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {PRICING_TIERS.map((tier, i) => {
          const matched = planByCode.get(tier.id.toUpperCase());
          const rate =
            matched && matched.monthly_price_per_branch > 0
              ? billingCycle === "ANNUAL"
                ? matched.annual_effective_monthly_per_branch
                : matched.monthly_price_per_branch
              : null;
          const priceLabel =
            rate !== null ? `${formatIdr(rate)} / branch / mo` : null;

          return (
            <PricingTierCard
              key={tier.id}
              tier={tier}
              index={i}
              billingCycle={billingCycle}
              priceLabel={priceLabel}
            />
          );
        })}
      </div>
    </div>
  );
}
