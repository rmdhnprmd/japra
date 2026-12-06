"use client";

import type { FxTransactionRecord } from "@japra/api-contract";
import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface FxTransactionsTableCardProps {
  transactions: FxTransactionRecord[];
  canMutate: boolean;
  busy: boolean;
  settleRateById: Record<string, string>;
  onSettleRateChange: (txId: string, value: string) => void;
  onSettle: (txId: string) => Promise<void>;
}

export function FxTransactionsTableCard({
  transactions,
  canMutate,
  busy,
  settleRateById,
  onSettleRateChange,
  onSettle,
}: FxTransactionsTableCardProps) {
  return (
    <ErpFormSectionCard
      icon={ArrowLeftRight}
      title="FX Exposure & Realized Settlement Ledger"
      description="Settle open foreign-currency positions to recognize realized PSAK 10 FX gain/loss."
      className="space-y-4"
    >
      <ErpTableShell
        isEmpty={transactions.length === 0}
        emptyMessage="No FX transactions recorded yet."
        minWidthClassName="min-w-[720px]"
        head={
          <tr>
            <th className="px-4 py-2.5">Reference / Party</th>
            <th className="px-4 py-2.5">Type</th>
            <th className="px-4 py-2.5 text-right">Foreign Amount</th>
            <th className="px-4 py-2.5 text-right">Booking (IDR)</th>
            <th className="px-4 py-2.5 text-right">Realized Gain/Loss</th>
            <th className="px-4 py-2.5 text-right">Status / Action</th>
          </tr>
        }
      >
        {transactions.map((tx) => (
          <tr key={tx.id} className="hover:bg-surface-2/60">
            <td className="px-4 py-2.5">
              <p className="font-mono font-semibold text-ink">
                {tx.reference_code}
              </p>
              {tx.counterparty_name ? (
                <p className="text-[11px] text-muted">{tx.counterparty_name}</p>
              ) : null}
            </td>
            <td className="px-4 py-2.5">
              <ErpStatusBadge tone={tx.direction === "AR" ? "sky" : "peach"}>
                {tx.direction}
              </ErpStatusBadge>
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-ink">
              {tx.foreign_amount.toLocaleString("en-US")} {tx.currency_code}
            </td>
            <td className="px-4 py-2.5 text-right font-mono text-ink">
              {formatIdr(tx.booking_base_amount)}
            </td>
            <td
              className={`px-4 py-2.5 text-right font-mono font-medium ${
                tx.realized_gain_loss_idr === null
                  ? "text-muted"
                  : tx.realized_gain_loss_idr >= 0
                    ? "text-positive"
                    : "text-danger-ink"
              }`}
            >
              {tx.realized_gain_loss_idr !== null
                ? formatIdr(tx.realized_gain_loss_idr)
                : "—"}
            </td>
            <td className="px-4 py-2.5 text-right">
              {tx.status === "OPEN" && canMutate ? (
                <div className="inline-flex items-center justify-end gap-1.5">
                  <ErpInput
                    id={`fx-settle-rate-${tx.id}`}
                    name="settlement_rate"
                    type="number"
                    step="0.01"
                    min="0.01"
                    noMargin
                    sizeVariant="compact"
                    mono
                    aria-label={`Settlement rate for ${tx.reference_code}`}
                    placeholder="Settle rate"
                    value={settleRateById[tx.id] ?? ""}
                    onChange={(e) => onSettleRateChange(tx.id, e.target.value)}
                    className="w-28"
                  />
                  <ErpButton
                    variant="positive"
                    size="xs"
                    disabled={busy}
                    onClick={() => void onSettle(tx.id)}
                  >
                    Settle
                  </ErpButton>
                </div>
              ) : (
                <div className="inline-flex flex-wrap items-center justify-end gap-2">
                  {tx.settlement_journal_entry_id ? (
                    <Link
                      href={`/finance/journals/${tx.settlement_journal_entry_id}`}
                      className="font-mono text-[11px] text-accent hover:underline"
                    >
                      Journal →
                    </Link>
                  ) : null}
                  <ErpStatusBadge
                    tone={tx.status === "OPEN" ? "warning" : "mint"}
                  >
                    {tx.status}
                  </ErpStatusBadge>
                </div>
              )}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </ErpFormSectionCard>
  );
}
