"use client";

import type { CrmLoyaltyTierRecord } from "@japra/api-contract";
import { Award, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { createLoyaltyTier } from "@/lib/workspace/client/crmClient";
import { formatIdr } from "@/lib/workspace/formatters";

interface Props {
  tiers: CrmLoyaltyTierRecord[];
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function LoyaltyTiersTab({ tiers, onRefresh, onError }: Props) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [minSpend, setMinSpend] = useState("0");
  const [minPoints, setMinPoints] = useState("0");
  const [earnRate, setEarnRate] = useState("1");
  const [pointValue, setPointValue] = useState("100");
  const [discountPct, setDiscountPct] = useState("0");
  const { submitting, runAction } = useErpAsyncAction(onError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const createdCode = code.toUpperCase();
    await runAction(
      () =>
        createLoyaltyTier({
          code,
          name,
          min_lifetime_spend: Number(minSpend) || 0,
          min_points: Number(minPoints) || 0,
          earn_rate_per_10k: Number(earnRate) || 1,
          point_value_idr: Number(pointValue) || 100,
          discount_pct: Number(discountPct) || 0,
          sort_order: tiers.length + 1,
        }),
      {
        errorFallback: "Failed to create tier.",
        onSuccess: async () => {
          setCode("");
          setName("");
          await onRefresh(`Tier ${createdCode} created.`);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <ErpFormSectionCard
        icon={Award}
        title="Create Loyalty Tier"
        description="Define member tier thresholds, points earn multiplier, point valuation, and member discount."
        className="space-y-4"
      >
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <ErpFormField htmlFor="crm-tier-code" label="Tier Code" size="compact" required>
            <ErpInput
              id="crm-tier-code"
              name="code"
              sizeVariant="compact"
              mono
              required
              placeholder="GOLD"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="uppercase"
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-name" label="Tier Name" size="compact" required>
            <ErpInput
              id="crm-tier-name"
              name="name"
              sizeVariant="compact"
              required
              placeholder="Gold VIP"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-min-spend" label="Min Lifetime Spend (IDR)" size="compact">
            <ErpInput
              id="crm-tier-min-spend"
              name="min_lifetime_spend"
              type="number"
              min={0}
              sizeVariant="compact"
              mono
              value={minSpend}
              onChange={(e) => setMinSpend(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-min-points" label="Min Points" size="compact">
            <ErpInput
              id="crm-tier-min-points"
              name="min_points"
              type="number"
              min={0}
              sizeVariant="compact"
              mono
              value={minPoints}
              onChange={(e) => setMinPoints(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-earn-rate" label="Earn Rate / 10k IDR" size="compact">
            <ErpInput
              id="crm-tier-earn-rate"
              name="earn_rate_per_10k"
              type="number"
              step="0.1"
              min={0}
              sizeVariant="compact"
              mono
              value={earnRate}
              onChange={(e) => setEarnRate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-point-value" label="Point Value (IDR)" size="compact">
            <ErpInput
              id="crm-tier-point-value"
              name="point_value_idr"
              type="number"
              min={0}
              sizeVariant="compact"
              mono
              value={pointValue}
              onChange={(e) => setPointValue(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="crm-tier-discount" label="Member Discount (%)" size="compact">
            <ErpInput
              id="crm-tier-discount"
              name="discount_pct"
              type="number"
              min={0}
              max={100}
              step="0.5"
              sizeVariant="compact"
              mono
              value={discountPct}
              onChange={(e) => setDiscountPct(e.target.value)}
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton type="submit" size="sm" fullWidth disabled={submitting}>
              <Plus className="size-3.5" aria-hidden />
              <span>{submitting ? "Creating..." : "Add Tier"}</span>
            </ErpButton>
          </div>
        </form>
      </ErpFormSectionCard>

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Code</th>
            <th className="px-4 py-2.5">Name</th>
            <th className="px-4 py-2.5 text-right">Min Spend</th>
            <th className="px-4 py-2.5 text-right">Earn / 10k</th>
            <th className="px-4 py-2.5 text-right">Point Value</th>
            <th className="px-4 py-2.5 text-right">Discount %</th>
          </tr>
        }
      >
        {tiers.length === 0 ? (
          <ErpTableEmptyRow colSpan={6} message="No loyalty tiers configured yet." />
        ) : (
          tiers.map((tier) => (
            <tr key={tier.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-mono font-semibold text-ink">{tier.code}</td>
              <td className="px-4 py-2.5 font-medium text-ink">{tier.name}</td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(tier.min_lifetime_spend)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {tier.earn_rate_per_10k} pts
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(tier.point_value_idr)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {tier.discount_pct}%
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
