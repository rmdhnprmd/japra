"use client";

import type { AccountingPeriodDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpButton, ErpInput } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

const PERIOD_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  OPEN: "mint",
  REOPENED_48H: "warning",
  LOCKED: "surface",
  PENDING_LOCK: "sky",
  PENDING_REOPEN: "lavender",
};

interface PeriodCardProps {
  period: AccountingPeriodDto;
  canLock: boolean;
  submitting: boolean;
  onLockPeriod: (periodId: string) => Promise<void>;
  onRequestLock: (periodId: string) => Promise<void>;
  onRequestReopen: (periodId: string, reason: string) => Promise<void>;
}

export function PeriodCard({
  period,
  canLock,
  submitting,
  onLockPeriod,
  onRequestLock,
  onRequestReopen,
}: PeriodCardProps) {
  const [isReopening, setIsReopening] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-sm font-semibold text-accent">
            {period.period_year_month} · {period.branch_name ?? "Branch"}
          </p>
          <p className="text-[11px] text-muted">
            Reopen count: {period.reopen_count}{" "}
            {period.reopen_count >= 2 ? "(Next reopen requires Platform Compliance SLA)" : ""}
            {period.reopen_window_ends_at && period.status === "REOPENED_48H"
              ? ` · 48h Window ends ${formatDateTimeId(period.reopen_window_ends_at)}`
              : ""}
            {period.compliance_clearance_status
              ? ` · Compliance: ${formatEnumLabel(period.compliance_clearance_status)}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ErpStatusBadge
            tone={PERIOD_STATUS_TONES[period.status] ?? "surface"}
            mono={false}
          >
            {formatEnumLabel(period.status)}
          </ErpStatusBadge>
          {canLock && ["OPEN", "REOPENED_48H"].includes(period.status) ? (
            <>
              <ErpButton
                size="sm"
                disabled={submitting}
                onClick={() => onLockPeriod(period.id)}
              >
                Lock Period (0-Override)
              </ErpButton>
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => onRequestLock(period.id)}
                className="text-[11px]"
              >
                Request TA Lock (0-Acc)
              </ErpButton>
            </>
          ) : null}
          {period.status === "LOCKED" ? (
            <ErpButton
              variant="secondary"
              size="sm"
              onClick={() => setIsReopening((prev) => !prev)}
            >
              Request 48h Reopen
            </ErpButton>
          ) : null}
        </div>
      </div>

      {isReopening ? (
        <div className="mt-4 flex flex-wrap gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5">
          <ErpInput
            noMargin
            sizeVariant="compact"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Audit justification for reopening locked period..."
            className="flex-1 bg-surface text-xs"
          />
          <ErpButton
            variant="cta"
            size="sm"
            disabled={submitting || reopenReason.trim().length < 5}
            onClick={async () => {
              await onRequestReopen(period.id, reopenReason.trim());
              setIsReopening(false);
              setReopenReason("");
            }}
          >
            {period.reopen_count >= 2
              ? "Escalate to Platform Compliance"
              : "Submit to TA PIN Approval"}
          </ErpButton>
        </div>
      ) : null}
    </div>
  );
}
