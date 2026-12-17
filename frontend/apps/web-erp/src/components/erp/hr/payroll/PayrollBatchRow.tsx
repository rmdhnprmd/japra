"use client";

import type {
  BankExportFormat,
  PayrollBatchDto,
  PayslipPasswordMode,
} from "@japra/api-contract";
import { ChevronDown, Lock, Mail, MessageSquare } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpLinkButton,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import { PayrollBatchItemsTable } from "./PayrollBatchItemsTable";
import { PayrollBatchTotalsStrip } from "./PayrollBatchTotalsStrip";
import { PayrollPayoutSection } from "./PayrollPayoutSection";
import {
  getBatchActionState,
  getPayrollScopeMeta,
  getPayrollStatusMeta,
  pluralize,
  type PayrollRoleCapabilities,
} from "./payrollUtils";

interface PayrollBatchRowProps {
  batch: PayrollBatchDto;
  capabilities: PayrollRoleCapabilities;
  expanded: boolean;
  submitting: boolean;
  onToggle: (batchId: string) => void;
  onSubmitForVerify: (batchId: string) => Promise<void>;
  onVerify: (batchId: string) => Promise<void>;
  onOpenDisburse: (batch: PayrollBatchDto) => void;
  onOpenRetry: (batch: PayrollBatchDto) => void;
  onExportBankFile?: (batchId: string, format: BankExportFormat) => Promise<void>;
  onConfirmBankTransfer?: (batchId: string, reference?: string) => Promise<void>;
  onDownloadPayslip?: (batchId: string, item: PayrollBatchDto["items"][number]) => Promise<void>;
  onDistributePayslips?: (
    batchId: string,
    payload: {
      channels: Array<"EMAIL" | "WHATSAPP">;
      force_resend?: boolean;
      password_mode?: PayslipPasswordMode;
    },
  ) => Promise<void>;
}

export function PayrollBatchRow({
  batch,
  capabilities,
  expanded,
  submitting,
  onToggle,
  onSubmitForVerify,
  onVerify,
  onOpenDisburse,
  onOpenRetry,
  onExportBankFile,
  onConfirmBankTransfer,
  onDownloadPayslip,
  onDistributePayslips,
}: PayrollBatchRowProps) {
  const [distPasswordMode, setDistPasswordMode] = useState<PayslipPasswordMode | "">("");
  const scopeMeta = getPayrollScopeMeta(batch.batch_scope);
  const statusMeta = getPayrollStatusMeta(batch.status);
  const actions = getBatchActionState(batch, capabilities);
  const panelId = `payroll-batch-panel-${batch.id}`;
  const distributions = batch.payslip_distributions ?? [];
  const canDistribute =
    !batch.redacted &&
    batch.items.length > 0 &&
    batch.status !== "REJECTED" &&
    batch.status !== "REJECTED_BY_AUDITOR" &&
    (capabilities.can_disburse || capabilities.can_draft || capabilities.can_verify);

  return (
    <li className="transition-colors">
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 transition-colors sm:px-5",
          expanded ? "bg-surface-2/35" : "hover:bg-surface-2/25",
        )}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => onToggle(batch.id)}
          className="group flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span
            aria-hidden
            className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-line bg-bg/60 text-muted transition-colors group-hover:border-line-strong group-hover:text-ink"
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-200",
                expanded && "rotate-180",
              )}
            />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold tracking-tight text-ink">
                {batch.batch_number}
              </span>
              {batch.run_type === "THR" ? (
                <ErpStatusBadge tone="sky" mono={false}>
                  THR Run
                </ErpStatusBadge>
              ) : null}
              {batch.is_year_end_reconciliation ? (
                <ErpStatusBadge tone="lavender" mono={false}>
                  Pasal 17 Dec
                </ErpStatusBadge>
              ) : null}
              <ErpStatusBadge tone={scopeMeta.tone} mono={false}>
                {scopeMeta.label}
              </ErpStatusBadge>
              <ErpStatusBadge tone={statusMeta.tone} mono={false}>
                {statusMeta.label}
              </ErpStatusBadge>
            </div>

            <p className="mt-1 text-[11.5px] text-muted">
              {batch.branch_name ?? "HO / All"} · {pluralize(batch.recipient_count, "recipient")}
              {batch.created_by_name ? ` · Prepared by ${batch.created_by_name}` : ""}
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-3 pl-9 sm:pl-0">
          <div className="text-right">
            {batch.redacted ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <Lock className="size-3.5" aria-hidden />
                Redacted
              </span>
            ) : (
              <>
                <p className="font-mono text-sm font-semibold tabular-nums text-ink">
                  {formatIdr(batch.total_net_amount ?? 0)}
                </p>
                <p className="text-[10.5px] text-muted">Net take-home</p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {actions.canSubmit ? (
              <ErpButton
                variant="cta"
                size="sm"
                disabled={submitting}
                onClick={() => onSubmitForVerify(batch.id)}
              >
                Submit Batch
              </ErpButton>
            ) : null}

            {actions.canVerify ? (
              <ErpButton
                variant="primary"
                size="sm"
                disabled={submitting}
                onClick={() => onVerify(batch.id)}
              >
                Verify → Approval
              </ErpButton>
            ) : null}

            {actions.canReviewApproval ? (
              <ErpLinkButton href="/approvals" variant="secondary" size="sm" rounded="lg">
                Approval Inbox →
              </ErpLinkButton>
            ) : null}

            {actions.canDisburse ? (
              <ErpButton
                variant="positive"
                size="sm"
                disabled={submitting}
                onClick={() => onOpenDisburse(batch)}
              >
                Disburse &amp; Post GL
              </ErpButton>
            ) : null}

            {actions.canRetry ? (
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
        </div>
      </div>

      {expanded ? (
        <div
          id={panelId}
          className="space-y-4 border-t border-line/70 bg-bg/35 px-4 py-4 sm:px-5"
        >
          {batch.redacted ? (
            <ErpCallout tone="caution" className="p-3.5">
              Salary amounts and recipient details for the {scopeMeta.label} sub-batch are hidden
              under HR, Accountant, and Branch Manager privacy controls.
            </ErpCallout>
          ) : (
            <>
              <PayrollBatchTotalsStrip batch={batch} />

              {batch.status === "AWAITING_AUDITOR_SIGN_OFF" ? (
                <ErpCallout tone="caution" className="p-3.5">
                  Awaiting External Auditor sign-off (24-hour 256-bit link sent to the verified
                  auditor). Disbursement remains locked until approved for disbursement.
                  {batch.auditor_challenge_expires_at
                    ? ` Expires: ${formatDateTimeId(batch.auditor_challenge_expires_at)}`
                    : ""}
                </ErpCallout>
              ) : null}

              {batch.notes ? (
                <p className="text-xs text-muted">
                  <span className="font-medium text-ink">Notes:</span> {batch.notes}
                </p>
              ) : null}

              {canDistribute && onDistributePayslips ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--erp-r-tile)] border border-line bg-surface px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">Slip Gaji PDF Distribution:</span>
                    <span className="text-muted">
                      Sent {distributions.filter((d) => d.status === "SENT").length} · Failed{" "}
                      {distributions.filter((d) => d.status === "FAILED").length}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ErpSelect
                      aria-label="Payslip PDF encryption mode"
                      className="h-8 text-xs"
                      value={distPasswordMode}
                      onChange={(e) =>
                        setDistPasswordMode(e.target.value as PayslipPasswordMode | "")
                      }
                      disabled={submitting}
                    >
                      <option value="">Tenant Default Encryption</option>
                      <option value="NONE">No Password</option>
                      <option value="BIRTH_DATE">Birth Date (DDMMYYYY)</option>
                      <option value="NIK">Employee NIK</option>
                    </ErpSelect>
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting}
                      onClick={() =>
                        onDistributePayslips(batch.id, {
                          channels: ["EMAIL"],
                          ...(distPasswordMode ? { password_mode: distPasswordMode } : {}),
                        })
                      }
                    >
                      <Mail className="size-3.5" aria-hidden />
                      <span>Kirim Email</span>
                    </ErpButton>
                    <ErpButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting}
                      onClick={() =>
                        onDistributePayslips(batch.id, {
                          channels: ["WHATSAPP"],
                          ...(distPasswordMode ? { password_mode: distPasswordMode } : {}),
                        })
                      }
                    >
                      <MessageSquare className="size-3.5" aria-hidden />
                      <span>Kirim WhatsApp</span>
                    </ErpButton>
                  </div>
                </div>
              ) : null}

              <PayrollBatchItemsTable
                batchId={batch.id}
                items={batch.items}
                distributions={distributions}
                submitting={submitting}
                onDownloadPayslip={onDownloadPayslip}
              />

              {batch.payout_batch ? (
                <PayrollPayoutSection
                  batchId={batch.id}
                  payoutBatch={batch.payout_batch}
                  canDisburse={capabilities.can_disburse}
                  submitting={submitting}
                  onExportBankFile={onExportBankFile}
                  onConfirmBankTransfer={onConfirmBankTransfer}
                />
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
