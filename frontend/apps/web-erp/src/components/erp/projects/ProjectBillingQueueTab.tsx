"use client";

import type { ProjectBillingQueueItemDto, ProjectMilestoneDto } from "@japra/api-contract";
import { CheckCircle2, Receipt, XCircle } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { MILESTONE_STATUS_TONE } from "./projectStatusMeta";

interface ProjectBillingQueueTabProps {
  items: ProjectBillingQueueItemDto[];
  actorId: string | null;
  isTrialTa: boolean;
  canDecideBilling: boolean;
  canIssueInvoice: boolean;
  readOnly: boolean;
  submitting: boolean;
  onSelectProject: (projectId: string) => void;
  onDecideBilling: (
    projectId: string,
    milestone: ProjectMilestoneDto,
    decision: "APPROVE" | "REQUEST_REVISION" | "REJECT",
  ) => Promise<void>;
  onOpenIssueInvoice: (item: ProjectBillingQueueItemDto) => void;
}

export function ProjectBillingQueueTab({
  items,
  actorId,
  isTrialTa,
  canDecideBilling,
  canIssueInvoice,
  readOnly,
  submitting,
  onSelectProject,
  onDecideBilling,
  onOpenIssueInvoice,
}: ProjectBillingQueueTabProps) {
  return (
    <ErpTableShell
      head={
        <tr>
          <th className="px-4 py-3 text-left">Project / Milestone</th>
          <th className="px-4 py-3 text-left">Client / Proof</th>
          <th className="px-4 py-3 text-right">Termin Value</th>
          <th className="px-4 py-3 text-left">Status &amp; Invoice</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {items.length === 0 ? (
        <ErpTableEmptyRow colSpan={5} message="No billing requests or approved milestones waiting in the queue." />
      ) : (
        items.map((item) => {
          const isSelf = Boolean(actorId && item.billing_requested_by === actorId && !isTrialTa);
          const canReview = canDecideBilling && !readOnly && item.status === "BILLING_REQUESTED";
          const canInvoice = canIssueInvoice && !readOnly && item.status === "APPROVED" && !item.sales_invoice_id;

          return (
            <tr key={item.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-3">
                <ErpButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => onSelectProject(item.project_id)}
                  className="h-auto flex-col items-start gap-0 px-0 py-0 text-left hover:bg-transparent hover:underline"
                >
                  <span className="font-mono text-xs font-semibold text-accent">
                    {item.project_code} · {item.milestone_code}
                  </span>
                  <span className="text-sm font-medium text-ink">{item.title}</span>
                </ErpButton>
                <p className="text-[11px] text-muted">
                  {item.branch_name ?? "Branch"} · Requested {formatDateId(item.billing_date)} ·{" "}
                  {item.approved_billable_hours.toFixed(1)}h approved billable
                </p>
              </td>
              <td className="px-4 py-3 text-xs text-ink">
                <p className="font-medium">{item.customer_name ?? "No client linked"}</p>
                <p className="text-[11px] text-muted">
                  {item.deliverable_metadata?.file_name ?? "No deliverable file"}
                </p>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                {formatIdr(item.billing_amount)}
              </td>
              <td className="px-4 py-3">
                <div className="space-y-1">
                  <ErpStatusBadge tone={MILESTONE_STATUS_TONE[item.status]}>
                    {formatEnumLabel(item.status)}
                  </ErpStatusBadge>
                  {item.invoice_number ? (
                    <p className="font-mono text-[11px] text-positive">
                      {item.invoice_number} ({item.invoice_status ?? "ISSUED"})
                    </p>
                  ) : null}
                </div>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex flex-wrap justify-end gap-1.5">
                  {canReview ? (
                    <>
                      <ErpButton
                        size="xs"
                        variant="cta"
                        disabled={submitting || isSelf}
                        title={isSelf ? "SoD: billing requester cannot self-approve" : "Approve billing"}
                        onClick={() => void onDecideBilling(item.project_id, item, "APPROVE")}
                      >
                        <CheckCircle2 className="size-3.5" aria-hidden /> Approve
                      </ErpButton>
                      <ErpButton
                        size="xs"
                        variant="danger"
                        disabled={submitting || isSelf}
                        onClick={() => void onDecideBilling(item.project_id, item, "REJECT")}
                      >
                        <XCircle className="size-3.5" aria-hidden /> Reject
                      </ErpButton>
                    </>
                  ) : null}
                  {canInvoice ? (
                    <ErpButton
                      size="xs"
                      variant="cta"
                      disabled={submitting}
                      onClick={() => onOpenIssueInvoice(item)}
                    >
                      <Receipt className="size-3.5" aria-hidden /> Issue Invoice
                    </ErpButton>
                  ) : null}
                  {!canReview && !canInvoice ? (
                    <span className="text-[11px] text-muted">
                      {item.status === "INVOICED" ? "Completed" : isSelf ? "Awaiting checker" : "Read-only"}
                    </span>
                  ) : null}
                </div>
              </td>
            </tr>
          );
        })
      )}
    </ErpTableShell>
  );
}
