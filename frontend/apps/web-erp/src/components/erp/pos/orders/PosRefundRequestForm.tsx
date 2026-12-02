"use client";

import type { PosOrderDto, PosReturnCondition } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpButton,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface PosRefundRequestFormProps {
  order: PosOrderDto;
  submitting: boolean;
  onClose: () => void;
  onSubmitRefund: (payload: {
    pos_order_id: string;
    refund_method: "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER";
    reason: string;
    lines: Array<{ pos_order_line_id: string; qty: number; return_condition: PosReturnCondition }>;
  }) => Promise<boolean>;
}

export function PosRefundRequestForm({
  order,
  submitting,
  onClose,
  onSubmitRefund,
}: PosRefundRequestFormProps) {
  const [returnCondByLine, setReturnCondByLine] = useState<Record<string, PosReturnCondition>>({});
  const [refundMethod, setRefundMethod] = useState<"CASH" | "XENDIT_REFUND" | "BANK_TRANSFER">(
    order.payment_method === "QRIS" ? "XENDIT_REFUND" : "CASH",
  );
  const [refundReason, setRefundReason] = useState("");

  async function handleSubmit() {
    const ok = await onSubmitRefund({
      pos_order_id: order.id,
      refund_method: refundMethod,
      reason: refundReason.trim(),
      lines: order.lines.map((l) => ({
        pos_order_line_id: l.id,
        qty: l.qty,
        return_condition: returnCondByLine[l.id] ?? "AVAILABLE_STOCK",
      })),
    });
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpFormSectionCard
      title={`Cross-Shift Refund Request · ${order.receipt_number} (Tier 2 Tenant Admin Escalation)`}
      headerBorder={false}
      className="border-accent/40"
      actions={
        <ErpButton variant="ghost" size="sm" onClick={onClose}>
          Close
        </ErpButton>
      }
    >
      <div className="mt-4 space-y-4">
        <div className="space-y-2">
          {order.lines.map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg p-2.5 text-xs"
            >
              <span>
                {l.product_name ?? l.sku} · {l.qty} {l.uom_name} ({formatIdr(l.line_total)})
              </span>
              <ErpSelect
                noMargin
                sizeVariant="compact"
                aria-label={`Return condition for ${l.product_name ?? l.sku}`}
                value={returnCondByLine[l.id] ?? "AVAILABLE_STOCK"}
                onChange={(e) =>
                  setReturnCondByLine((prev) => ({
                    ...prev,
                    [l.id]: e.target.value as PosReturnCondition,
                  }))
                }
                className="w-auto bg-surface text-xs"
              >
                <option value="AVAILABLE_STOCK">Resellable (Available Stock)</option>
                <option value="DAMAGED_QUARANTINE">Damaged / Quarantine</option>
              </ErpSelect>
            </div>
          ))}
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          <ErpSelect
            noMargin
            aria-label="Refund method"
            value={refundMethod}
            onChange={(e) =>
              setRefundMethod(e.target.value as "CASH" | "XENDIT_REFUND" | "BANK_TRANSFER")
            }
          >
            <option value="CASH">Cash (Register Drawer)</option>
            <option value="XENDIT_REFUND">Xendit Refund (Automatic)</option>
            <option value="BANK_TRANSFER">Manual Bank Transfer</option>
          </ErpSelect>
          <ErpInput
            noMargin
            aria-label="Refund reason"
            placeholder="Refund reason required (min. 5 characters)"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
          />
          <ErpButton
            disabled={submitting || refundReason.trim().length < 5}
            onClick={() => void handleSubmit()}
          >
            Submit for Tenant Admin Approval
          </ErpButton>
        </div>
      </div>
    </ErpFormSectionCard>
  );
}
