"use client";

import { PosBadge, PosButton, PosCard } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { HeldBillRecord } from "@/lib/pos/indexedDb";
import { calculatePosCartTotals, formatIdr } from "@japra/shared";
import { Clock, Play, Tag, Trash2 } from "lucide-react";
import { useState } from "react";

interface HeldBillCardProps {
  bill: HeldBillRecord;
  serviceChargeRate?: number;
  isTaxInclusive?: boolean;
  branchTaxRate?: number;
  onResume: (id: string) => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
}

export function HeldBillCard({
  bill,
  serviceChargeRate = 0,
  isTaxInclusive = false,
  branchTaxRate = 0,
  onResume,
  onDiscard,
}: HeldBillCardProps) {
  const m = usePosMessages();
  const [resuming, setResuming] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const totals = calculatePosCartTotals(
    bill.lines.map((l) => ({
      qty: l.qty,
      unitPrice: l.unit_price,
      taxRate: l.tax_rate,
      discountAmount: l.discount_amount,
    })),
    {
      cartDiscountAmount: bill.cart_discount_amount,
      serviceChargeRate,
      isTaxInclusive,
      branchTaxRate,
    },
  );
  const totalQty = bill.lines.reduce((sum, l) => sum + l.qty, 0);
  const orderTypeLabel =
    bill.order_type && bill.order_type !== "DIRECT"
      ? m.pos.register.orderTypes[bill.order_type]
      : null;

  return (
    <PosCard padding="md" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-sm font-bold text-ink">{bill.label}</h2>
            <PosBadge tone="neutral">{totalQty} item</PosBadge>
            {orderTypeLabel ? (
              <PosBadge tone="info" mono={false}>
                {orderTypeLabel}
              </PosBadge>
            ) : null}
            {bill.order_label ? (
              <PosBadge tone="neutral" mono={false} icon={<Tag className="size-3" aria-hidden />}>
                {bill.order_label}
              </PosBadge>
            ) : null}
          </div>
          <p className="flex items-center gap-1.5 font-mono text-xs text-muted">
            <Clock className="size-3.5" aria-hidden />
            <span>
              Disimpan {new Date(bill.updated_at).toLocaleString("id-ID")}
              {bill.customer_name ? ` · ${bill.customer_name}` : ""}
            </span>
          </p>
        </div>

        <p className="font-display text-base font-extrabold text-ink tabular-nums">
          {formatIdr(totals.grandTotal)}
        </p>
      </div>

      {bill.lines.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 border-t border-line pt-2.5">
          {bill.lines.slice(0, 4).map((l) => (
            <span
              key={`${l.product_id}-${l.uom_name}`}
              className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-xs text-muted"
            >
              <span className="font-mono font-semibold text-ink">{l.qty}×</span> {l.product_name}
              {l.note ? <em className="ml-1 text-accent-text">({l.note})</em> : null}
            </span>
          ))}
          {bill.lines.length > 4 ? (
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-xs text-muted">
              +{bill.lines.length - 4} lainnya
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <PosButton
          variant="secondary"
          size="md"
          loading={discarding}
          disabled={resuming}
          leftIcon={<Trash2 className="size-3.5 text-danger" aria-hidden />}
          onClick={async () => {
            setDiscarding(true);
            await onDiscard(bill.id);
            setDiscarding(false);
          }}
        >
          {m.pos.heldBills.delete}
        </PosButton>

        <PosButton
          variant="primary"
          size="md"
          loading={resuming}
          disabled={discarding}
          leftIcon={<Play className="size-3.5" aria-hidden />}
          onClick={async () => {
            setResuming(true);
            await onResume(bill.id);
          }}
        >
          {m.pos.heldBills.resume}
        </PosButton>
      </div>
    </PosCard>
  );
}
