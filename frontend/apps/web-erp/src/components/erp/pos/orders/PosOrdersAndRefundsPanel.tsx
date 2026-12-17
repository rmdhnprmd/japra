"use client";

import type { PosOrderDto, PosRefundDto, PosReturnCondition, PosShiftDto } from "@japra/api-contract";
import { useState } from "react";
import { PosRefundRequestForm } from "@/components/erp/pos/orders/PosRefundRequestForm";
import { PosRefundStatusList } from "@/components/erp/pos/orders/PosRefundStatusList";
import { PosShiftsTable } from "@/components/erp/pos/orders/PosShiftsTable";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PosOrdersAndRefundsPanelProps {
  shifts: PosShiftDto[];
  orders: PosOrderDto[];
  refunds: PosRefundDto[];
  canSubmitRefund: boolean;
  submitting: boolean;
  onSubmitRefund: (payload: {
    pos_order_id: string;
    refund_method: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
    reason: string;
    lines: Array<{ pos_order_line_id: string; qty: number; return_condition: PosReturnCondition }>;
  }) => Promise<boolean>;
}

export function PosOrdersAndRefundsPanel({
  shifts,
  orders,
  refunds,
  canSubmitRefund,
  submitting,
  onSubmitRefund,
}: PosOrdersAndRefundsPanelProps) {
  const [selectedOrder, setSelectedOrder] = useState<PosOrderDto | null>(null);

  return (
    <div className="space-y-6">
      <PosShiftsTable shifts={shifts} />

      <section aria-labelledby="pos-orders-refunds-heading" className="space-y-3">
        <ErpSectionHeader
          id="pos-orders-refunds-heading"
          title="POS Orders & Cross-Shift Refunds"
        />
        <ErpTableShell
          isEmpty={orders.length === 0}
          emptyMessage="No POS orders recorded yet."
          head={
            <tr>
              <th className="px-4 py-2.5">Receipt</th>
              <th className="px-4 py-2.5">Method</th>
              <th className="px-4 py-2.5">Timestamp</th>
              <th className="px-4 py-2.5 text-right">Total</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          }
        >
          {orders.map((o) => (
            <tr key={o.id}>
              <td className="px-4 py-2.5 font-mono font-semibold text-ink">
                {o.receipt_number}
                {o.is_voided ? (
                  <ErpStatusBadge tone="danger" mono={false} className="ml-2 px-1.5">
                    Void
                  </ErpStatusBadge>
                ) : null}
              </td>
              <td className="px-4 py-2.5 text-muted">
                <div>{formatEnumLabel(o.payment_method)}</div>
                {o.payments && o.payments.length > 0 ? (
                  <div className="mt-0.5 space-y-0.5 font-mono text-[10px] text-muted">
                    {o.payments.map((p, idx) => (
                      <div key={p.id ?? idx}>
                        {p.channel_name ?? formatEnumLabel(p.payment_method)}: {formatIdr(p.amount)}
                        {p.approval_code ? ` (Appr: ${p.approval_code})` : ""}
                      </div>
                    ))}
                  </div>
                ) : null}
              </td>
              <td className="px-4 py-2.5 font-mono text-[11px] text-muted">
                {formatDateTimeId(o.transaction_timestamp)}
              </td>
              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                {formatIdr(o.total_amount)}
              </td>
              <td className="px-4 py-2.5 text-right">
                {canSubmitRefund && !o.is_voided && o.lines.length > 0 ? (
                  <ErpButton
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedOrder(o)}
                    className="px-2.5 py-1 text-[11px]"
                  >
                    Request Refund
                  </ErpButton>
                ) : null}
              </td>
            </tr>
          ))}
        </ErpTableShell>
      </section>

      {selectedOrder ? (
        <PosRefundRequestForm
          key={selectedOrder.id}
          order={selectedOrder}
          submitting={submitting}
          onClose={() => setSelectedOrder(null)}
          onSubmitRefund={onSubmitRefund}
        />
      ) : null}

      <PosRefundStatusList refunds={refunds} />
    </div>
  );
}