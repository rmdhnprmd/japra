"use client";

import type { PosAnomalyAuditDto, PosAnomalyResolution } from "@japra/api-contract";
import { useState } from "react";
import { ErpButton, ErpInput } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const RESOLUTION_OPTIONS: Array<{ value: PosAnomalyResolution; label: string }> = [
  { value: "AUDITED_ACCEPTED", label: "Accept as Promo / Price Expense" },
  { value: "CHARGED_TO_STAFF_RECEIVABLE", label: "Deduct Salary / Cashier Receivable (PP 36/2021)" },
  { value: "RESOLVED_REFUNDED", label: "Refund Overpayment / Duplicate QRIS" },
  { value: "RESOLVED_CASH_REVERSED", label: "Void / Correct Cash Entry" },
];

interface PosAnomalyAuditCardProps {
  audit: PosAnomalyAuditDto;
  canResolve: boolean;
  submitting: boolean;
  onResolveAnomaly: (
    auditId: string,
    payload: { resolution: PosAnomalyResolution; notes?: string },
  ) => Promise<boolean>;
}

/**
 * Renders a single offline POS anomaly audit record with isolated investigation notes state.
 */
export function PosAnomalyAuditCard({
  audit,
  canResolve,
  submitting,
  onResolveAnomaly,
}: PosAnomalyAuditCardProps) {
  const [notes, setNotes] = useState("");

  async function handleResolve(resolution: PosAnomalyResolution) {
    const ok = await onResolveAnomaly(audit.id, {
      resolution,
      notes: notes.trim() || undefined,
    });
    if (ok) {
      setNotes("");
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <ErpStatusBadge tone="danger" mono={false} className="px-2 text-[10.5px]">
              {formatEnumLabel(audit.rule_code)}
            </ErpStatusBadge>
            <span className="font-mono text-xs font-semibold text-ink tabular-nums">
              Variance / Amount: {formatIdr(audit.discrepancy_amount)}
            </span>
            <ErpStatusBadge tone="neutral" mono={false} className="px-2 text-[10.5px] font-normal text-muted">
              {formatEnumLabel(audit.status)}
            </ErpStatusBadge>
          </div>
          <p className="font-mono text-[11px] text-muted">
            Receipt: {audit.order?.receipt_number ?? "—"} · Cashier: {audit.cashier?.full_name ?? "—"} ·{" "}
            {audit.branch?.name ?? audit.branch_id} · {formatDateTimeId(audit.created_at)}
          </p>
          {audit.resolution_notes ? (
            <p className="text-xs text-ink">Notes: {audit.resolution_notes}</p>
          ) : null}
        </div>

        {canResolve && audit.status === "PENDING_AUDIT" ? (
          <div className="w-full space-y-2 pt-2 md:w-auto md:min-w-80">
            <ErpInput
              noMargin
              sizeVariant="compact"
              aria-label="Auditor or manager investigation notes"
              placeholder="Auditor or manager investigation notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs"
            />
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {RESOLUTION_OPTIONS.map((opt) => (
                <ErpButton
                  key={opt.value}
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleResolve(opt.value)}
                  className="justify-start px-2.5 text-left text-[11px]"
                >
                  {opt.label}
                </ErpButton>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
