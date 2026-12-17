"use client";

import { PosBadge, PosButton, PosCard } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import type { OfflineOrderRecord } from "@/lib/pos/indexedDb";
import { formatPaymentMethodLabel } from "@/lib/pos/paymentMethodLabel";
import { formatIdr } from "@japra/shared";
import { CheckCircle2, Clock, Printer, RotateCcw, ShieldOff, Tag } from "lucide-react";

interface OrderReceiptCardProps {
  order: OfflineOrderRecord;
  isOnline: boolean;
  onReprint: (order: OfflineOrderRecord) => void;
  onOpenVoid: (order: OfflineOrderRecord) => void;
  onOpenRefund: (order: OfflineOrderRecord) => void;
}

export function OrderReceiptCard({
  order,
  isOnline,
  onReprint,
  onOpenVoid,
  onOpenRefund,
}: OrderReceiptCardProps) {
  const m = usePosMessages();
  const isPendingSync = order.sync_status === "PENDING_SYNC";
  const orderTypeLabel =
    order.order_type && order.order_type !== "DIRECT"
      ? m.pos.register.orderTypes[order.order_type]
      : null;

  return (
    <PosCard padding="md" className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-ink">{order.receipt_number}</span>
            {order.shift_number ? (
              <PosBadge tone="neutral">{order.shift_number}</PosBadge>
            ) : null}
            <PosBadge tone="neutral" mono={false}>
              {formatPaymentMethodLabel(order.payment_method)}
            </PosBadge>
            {orderTypeLabel ? (
              <PosBadge tone="info" mono={false}>
                {orderTypeLabel}
              </PosBadge>
            ) : null}
            {order.order_label ? (
              <PosBadge tone="neutral" mono={false} icon={<Tag className="size-3" aria-hidden />}>
                {order.order_label}
              </PosBadge>
            ) : null}
            <PosBadge
              tone={isPendingSync ? "warning" : "positive"}
              icon={
                isPendingSync ? (
                  <Clock className="size-3" aria-hidden />
                ) : (
                  <CheckCircle2 className="size-3" aria-hidden />
                )
              }
            >
              {isPendingSync ? "ANTREAN LOKAL" : "TERSIMPAN SERVER"}
            </PosBadge>
            {order.is_voided ? <PosBadge tone="danger">VOID</PosBadge> : null}
          </div>

          <p className="font-mono text-xs text-muted tabular-nums">
            {order.lines.length} baris item ·{" "}
            {order.transaction_timestamp
              ? new Date(order.transaction_timestamp).toLocaleString("id-ID")
              : "—"}
          </p>
        </div>

        <p className="font-display text-base font-extrabold text-ink tabular-nums">
          {formatIdr(order.total_amount)}
        </p>
      </div>

      {order.payments && order.payments.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 border-t border-line/70 pt-2">
          {order.payments.map((p, idx) => (
            <span
              key={p.id ?? idx}
              className="rounded-lg border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-ink"
            >
              {p.channel_name ?? formatPaymentMethodLabel(p.payment_method)}: {formatIdr(p.amount)}
              {p.approval_code ? ` · Appr ${p.approval_code}` : ""}
            </span>
          ))}
          {order.voucher_code ? (
            <span className="rounded-lg border border-positive/30 bg-positive/10 px-2 py-0.5 font-mono text-[11px] text-positive">
              Voucher {order.voucher_code}: -{formatIdr(order.voucher_discount_amount ?? 0)}
            </span>
          ) : null}
          {(order.loyalty_points_redeemed ?? 0) > 0 ? (
            <span className="rounded-lg border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent-text">
              -{order.loyalty_points_redeemed} pts ({formatIdr(order.loyalty_redeem_amount ?? 0)})
            </span>
          ) : null}
        </div>
      ) : null}

      {order.lines.some((l) => Boolean(l.note)) ? (
        <div className="flex flex-wrap gap-1.5 border-t border-line/70 pt-2">
          {order.lines.map((line) => (
            <span
              key={line.id}
              className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[11px] text-muted"
            >
              <span className="font-mono font-semibold text-ink">{line.qty}×</span>{" "}
              {line.product_name ?? line.sku}
              {line.note ? <em className="ml-1 text-accent-text">({line.note})</em> : null}
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
        <PosButton
          variant="secondary"
          size="sm"
          leftIcon={<Printer className="size-3.5" aria-hidden />}
          onClick={() => onReprint(order)}
        >
          {m.pos.orders.reprint}
        </PosButton>

        {!order.is_voided && (!order.shift_status || order.shift_status === "OPEN") ? (
          <PosButton
            variant="danger"
            size="sm"
            leftIcon={<ShieldOff className="size-3.5" aria-hidden />}
            onClick={() => onOpenVoid(order)}
          >
            {m.pos.orders.voidSameShift}
          </PosButton>
        ) : null}

        {!order.is_voided &&
        order.sync_status === "SYNCED_COMMITTED" &&
        Boolean(order.shift_status) &&
        order.shift_status !== "OPEN" ? (
          <PosButton
            variant="secondary"
            size="sm"
            disabled={!isOnline}
            title={!isOnline ? m.pos.orders.refundOnlineOnly : undefined}
            leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
            onClick={() => onOpenRefund(order)}
          >
            {m.pos.orders.refundCrossShift}
          </PosButton>
        ) : null}
      </div>
    </PosCard>
  );
}
