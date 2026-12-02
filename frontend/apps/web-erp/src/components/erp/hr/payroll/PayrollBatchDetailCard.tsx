"use client";

import type { PayrollBatchDto } from "@japra/api-contract";
import { PayrollBatchItemsTable } from "@/components/erp/hr/payroll/PayrollBatchItemsTable";
import { PayrollBatchTotalsStrip } from "@/components/erp/hr/payroll/PayrollBatchTotalsStrip";
import { PayrollPayoutSection } from "@/components/erp/hr/payroll/PayrollPayoutSection";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton, ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";

interface PayrollBatchDetailCardProps {
  batch: PayrollBatchDto;
  canDraft: boolean;
  canVerify: boolean;
  canDisburse: boolean;
  submitting: boolean;
  onSubmitForVerify: (batchId: string) => Promise<void>;
  onVerify: (batchId: string) => Promise<void>;
  onOpenDisburse: (batch: PayrollBatchDto) => void;
  onOpenRetry: (batch: PayrollBatchDto) => void;
}

export function PayrollBatchDetailCard({
  batch,
  canDraft,
  canVerify,
  canDisburse,
  submitting,
  onSubmitForVerify,
  onVerify,
  onOpenDisburse,
  onOpenRetry,
}: PayrollBatchDetailCardProps) {
  const canSubmit = canDraft && (batch.status === "DRAFT" || batch.status === "REJECTED");
  const canDoVerify =
    canVerify &&
    batch.batch_scope === "REGULAR_STAFF" &&
    (batch.status === "DRAFT" || batch.status === "SUBMITTED");
  const canDoDisburse = canDisburse && batch.status === "APPROVED_FOR_DISBURSEMENT";
  const canDoRetry = canDisburse && batch.status === "PARTIALLY_FAILED_DISBURSEMENT";

  return (
    <ErpDocumentCard
      documentNumber={batch.batch_number}
      badges={
        <>
          <ErpStatusBadge tone="surface" mono={false} className="text-[10.5px]">
            {formatEnumLabel(batch.batch_scope)}
          </ErpStatusBadge>
          <ErpStatusBadge tone="sky" mono={false} className="text-[10.5px]">
            {formatEnumLabel(batch.status)}
          </ErpStatusBadge>
        </>
      }
      subtitle={`Period ${batch.period_year_month} · ${batch.branch_name ?? "HO / All"} · ${batch.recipient_count} ${batch.recipient_count === 1 ? "recipient" : "recipients"} · Created by: ${batch.created_by_name ?? "-"}`}
      headerRight={
        <div className="flex flex-wrap gap-2 text-xs">
          {canSubmit ? (
            <ErpButton
              variant="cta"
              size="sm"
              disabled={submitting}
              onClick={() => onSubmitForVerify(batch.id)}
            >
              Submit Batch
            </ErpButton>
          ) : null}
          {canDoVerify ? (
            <ErpButton size="sm" disabled={submitting} onClick={() => onVerify(batch.id)}>
              Accountant Verify → Approval
            </ErpButton>
          ) : null}
          {batch.status === "VERIFIED" || batch.status === "PENDING_APPROVAL" ? (
            <ErpLinkButton href="/approvals" variant="secondary" size="sm">
              Review in Approval Inbox →
            </ErpLinkButton>
          ) : null}
          {canDoDisburse ? (
            <ErpButton
              variant="positive"
              size="sm"
              disabled={submitting}
              onClick={() => onOpenDisburse(batch)}
            >
              Disburse Payroll &amp; Post GL
            </ErpButton>
          ) : null}
          {canDoRetry ? (
            <ErpButton
              variant="warning"
              size="sm"
              disabled={submitting}
              onClick={() => onOpenRetry(batch)}
            >
              Retry Failed Payouts
            </ErpButton>
          ) : null}
        </div>
      }
    >
      {batch.redacted ? (
        <ErpCallout tone="caution" className="p-3.5">
          Salary amounts and recipient details for the {formatEnumLabel(batch.batch_scope)}{" "}
          sub-batch are hidden under HR, Accountant, and Branch Manager privacy controls.
        </ErpCallout>
      ) : (
        <>
          <PayrollBatchTotalsStrip batch={batch} />

          {batch.status === "AWAITING_AUDITOR_SIGN_OFF" ? (
            <ErpCallout tone="caution" className="mt-4 p-3.5">
              Awaiting External Auditor sign-off (24-hour 256-bit link sent to the verified auditor).
              Disbursement remains locked until approved for disbursement.
              {batch.auditor_challenge_expires_at
                ? ` Expires: ${formatDateTimeId(batch.auditor_challenge_expires_at)}`
                : ""}
            </ErpCallout>
          ) : null}

          <PayrollBatchItemsTable items={batch.items} />

          {batch.payout_batch ? <PayrollPayoutSection payoutBatch={batch.payout_batch} /> : null}
        </>
      )}
    </ErpDocumentCard>
  );
}
