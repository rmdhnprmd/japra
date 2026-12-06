"use client";

import type {
  CrmLoyaltyAccountRecord,
  CrmLoyaltyLedgerRecord,
  CustomerDto,
} from "@japra/api-contract";
import { History } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  ErpTableEmptyRow,
  ErpTableShell,
} from "@/components/erp/shared/ui/ErpTableShell";
import {
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import { LoyaltyPointsFormCard } from "./LoyaltyPointsFormCard";

interface Props {
  accounts: CrmLoyaltyAccountRecord[];
  ledger: CrmLoyaltyLedgerRecord[];
  customers: CustomerDto[];
  activeBranchId?: string;
  onRefresh: (notice: string) => Promise<void>;
  onError: (msg: string) => void;
}

export function LoyaltyAccountsTab({
  accounts,
  ledger,
  customers,
  activeBranchId,
  onRefresh,
  onError,
}: Props) {
  return (
    <div className="space-y-6">
      <LoyaltyPointsFormCard
        customers={customers}
        activeBranchId={activeBranchId}
        onRefresh={onRefresh}
        onError={onError}
      />

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Customer</th>
            <th className="px-4 py-2.5">Tier</th>
            <th className="px-4 py-2.5 text-right">Points Balance</th>
            <th className="px-4 py-2.5 text-right">Lifetime Spend</th>
            <th className="px-4 py-2.5 text-right">Est. Value (IDR)</th>
          </tr>
        }
      >
        {accounts.length === 0 ? (
          <ErpTableEmptyRow colSpan={5} message="No loyalty accounts enrolled yet." />
        ) : (
          accounts.map((acc) => (
            <tr key={acc.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-2.5 font-medium text-ink">
                {acc.customer_name}{" "}
                <span className="font-mono text-[11px] text-muted">({acc.customer_code})</span>
              </td>
              <td className="px-4 py-2.5">
                <ErpStatusBadge tone="lavender" mono={false}>
                  {acc.tier_name ?? "Standard"}
                </ErpStatusBadge>
              </td>
              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                {formatGroupedNumber(acc.points_balance)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(acc.lifetime_spend)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                {formatIdr(acc.points_balance * acc.point_value_idr)}
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>

      <ErpFormSectionCard
        icon={History}
        title="Recent Points Ledger (PSAK 72 Audit Trail)"
        description="Latest 15 loyalty point movements and their monetary liability impact."
        className="space-y-4"
      >
        <ErpTableShell
          head={
            <tr>
              <th className="px-4 py-2.5">Customer</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5 text-right">Delta</th>
              <th className="px-4 py-2.5 text-right">Balance</th>
              <th className="px-4 py-2.5 text-right">Value (IDR)</th>
              <th className="px-4 py-2.5">Notes</th>
            </tr>
          }
        >
          {ledger.length === 0 ? (
            <ErpTableEmptyRow colSpan={6} message="No loyalty ledger movements recorded yet." />
          ) : (
            ledger.slice(0, 15).map((row) => (
              <tr key={row.id} className="hover:bg-surface-2/60">
                <td className="px-4 py-2.5 font-medium text-ink">{row.customer_name}</td>
                <td className="px-4 py-2.5">
                  <ErpStatusBadge tone={row.points_delta >= 0 ? "mint" : "peach"}>
                    {formatEnumLabel(row.entry_type)}
                  </ErpStatusBadge>
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                    row.points_delta >= 0 ? "text-positive" : "text-danger-ink"
                  }`}
                >
                  {row.points_delta >= 0
                    ? `+${formatGroupedNumber(row.points_delta)}`
                    : formatGroupedNumber(row.points_delta)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                  {formatGroupedNumber(row.balance_after)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                  {formatIdr(row.monetary_value)}
                </td>
                <td className="px-4 py-2.5 text-muted">{row.notes ?? "—"}</td>
              </tr>
            ))
          )}
        </ErpTableShell>
      </ErpFormSectionCard>
    </div>
  );
}
