"use client";

import type { ProjectMilestoneDto } from "@japra/api-contract";
import { CheckCircle2, FileCheck2, FileUp, Receipt, XCircle } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { MILESTONE_STATUS_TONE } from "./projectStatusMeta";

interface ProjectMilestoneCardProps {
  milestone: ProjectMilestoneDto;
  actorId: string | null;
  isTrialTa: boolean;
  canManage: boolean;
  canDecideBilling: boolean;
  canIssueInvoice: boolean;
  readOnly: boolean;
  submitting: boolean;
  onOpenDeliverable: (m: ProjectMilestoneDto) => void;
  onRequestBilling: (m: ProjectMilestoneDto) => Promise<void>;
  onDecideBilling: (m: ProjectMilestoneDto, decision: "APPROVE" | "REQUEST_REVISION" | "REJECT") => Promise<void>;
  onOpenIssueInvoice: (m: ProjectMilestoneDto) => void;
}

export function ProjectMilestoneCard({
  milestone: m,
  actorId,
  isTrialTa,
  canManage,
  canDecideBilling,
  canIssueInvoice,
  readOnly,
  submitting,
  onOpenDeliverable,
  onRequestBilling,
  onDecideBilling,
  onOpenIssueInvoice,
}: ProjectMilestoneCardProps) {
  const hasProof = Boolean(m.deliverable_file_path) || m.status === "DELIVERABLE_UPLOADED";
  const canUploadProof = canManage && !readOnly && ["PENDING", "IN_PROGRESS", "DELIVERABLE_UPLOADED"].includes(m.status);
  const canAskBilling = canManage && !readOnly && hasProof && ["PENDING", "IN_PROGRESS", "DELIVERABLE_UPLOADED"].includes(m.status);
  const isSelf = Boolean(actorId && m.billing_requested_by === actorId && !isTrialTa);
  const canReview = canDecideBilling && !readOnly && m.status === "BILLING_REQUESTED";
  const canInvoice = canIssueInvoice && !readOnly && m.status === "APPROVED" && !m.sales_invoice_id;

  return (
    <div className="rounded-xl border border-line bg-surface-2/40 p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-ink">{m.milestone_code}</span>
            <span className="text-sm font-medium text-ink">{m.title}</span>
            <ErpStatusBadge tone={MILESTONE_STATUS_TONE[m.status]}>
              {formatEnumLabel(m.status)}
            </ErpStatusBadge>
            {m.approval_sla ? <ErpSlaBadge sla={m.approval_sla} showDueDate /> : null}
          </div>
          <p className="text-xs text-muted">
            Due {formatDateId(m.due_date)} · Progress {m.progress_pct}% · Termin {formatIdr(m.billing_amount)}
          </p>
          {m.deliverable_metadata?.file_name ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-positive">
              <FileCheck2 className="size-3.5" aria-hidden />
              Proof: {m.deliverable_metadata.file_name}
              {m.deliverable_uploaded_by_name ? ` (by ${m.deliverable_uploaded_by_name})` : ""}
            </p>
          ) : (
            <p className="text-[11px] text-warning-ink">Deliverable proof not attached yet.</p>
          )}
          {m.invoice_number ? (
            <p className="font-mono text-[11px] text-[var(--tint-ink-sky)]">
              Sales Invoice: {m.invoice_number} ({m.invoice_status ?? "POSTED"})
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {canUploadProof ? (
            <ErpButton size="xs" variant="secondary" disabled={submitting} onClick={() => onOpenDeliverable(m)}>
              <FileUp className="size-3.5" aria-hidden /> {hasProof ? "Replace Proof" : "Upload Deliverable"}
            </ErpButton>
          ) : null}
          {canAskBilling ? (
            <ErpButton size="xs" variant="primary" disabled={submitting} onClick={() => void onRequestBilling(m)}>
              Request Billing
            </ErpButton>
          ) : null}
          {canReview ? (
            <>
              <ErpButton
                size="xs"
                variant="cta"
                disabled={submitting || isSelf}
                title={isSelf ? "SoD: requester cannot self-approve billing" : "Approve billing"}
                onClick={() => void onDecideBilling(m, "APPROVE")}
              >
                <CheckCircle2 className="size-3.5" aria-hidden /> Approve Billing
              </ErpButton>
              <ErpButton size="xs" variant="ghost" disabled={submitting || isSelf} onClick={() => void onDecideBilling(m, "REQUEST_REVISION")}>
                Revision
              </ErpButton>
              <ErpButton size="xs" variant="danger" disabled={submitting || isSelf} onClick={() => void onDecideBilling(m, "REJECT")}>
                <XCircle className="size-3.5" aria-hidden /> Reject
              </ErpButton>
            </>
          ) : null}
          {canInvoice ? (
            <ErpButton size="xs" variant="cta" disabled={submitting} onClick={() => onOpenIssueInvoice(m)}>
              <Receipt className="size-3.5" aria-hidden /> Issue Invoice
            </ErpButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}
