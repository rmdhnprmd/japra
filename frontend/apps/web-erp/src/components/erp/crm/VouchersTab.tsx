"use client";

import type { CrmLoyaltyTierRecord, CrmVoucherRecord } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import { formatGroupedNumber, formatIdr } from "@/lib/workspace/formatters";
import { VoucherCreateFormCard } from "./VoucherCreateFormCard";
import { VoucherSimulatorCard } from "./VoucherSimulatorCard";

interface Props {
  vouchers: CrmVoucherRecord[];
  tiers: CrmLoyaltyTierRecord[];
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function VouchersTab({ vouchers, tiers, onRefresh, onError }: Props) {
  return (
    <div className="space-y-6">
      <VoucherCreateFormCard tiers={tiers} onRefresh={onRefresh} onError={onError} />
      <VoucherSimulatorCard />

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Code</th>
            <th className="px-4 py-2.5">Name</th>
            <th className="px-4 py-2.5">Discount</th>
            <th className="px-4 py-2.5 text-right">Min Order</th>
            <th className="px-4 py-2.5">Min Tier</th>
            <th className="px-4 py-2.5 text-right">Used</th>
          </tr>
        }
      >
        {vouchers.length === 0 ? (
          <ErpTableEmptyRow colSpan={6} message="No vouchers configured yet." />
        ) : (
          vouchers.map((v) => (
            <tr key={v.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-mono font-semibold text-ink">{v.code}</td>
              <td className="px-4 py-2.5 font-medium text-ink">{v.name}</td>
              <td className="px-4 py-2.5 font-mono text-ink">
                {v.discount_type === "PERCENTAGE"
                  ? `${v.discount_value}%${v.max_discount_amount ? ` (max ${formatIdr(v.max_discount_amount)})` : ""}`
                  : formatIdr(v.discount_value)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(v.min_order_amount)}
              </td>
              <td className="px-4 py-2.5">
                <ErpStatusBadge tone={v.min_tier_name ? "lavender" : "neutral"} mono={false}>
                  {v.min_tier_name ?? "All"}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatGroupedNumber(v.used_count)}
                {v.usage_limit_total ? ` / ${formatGroupedNumber(v.usage_limit_total)}` : ""}
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
