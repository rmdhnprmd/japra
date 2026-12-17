"use client";

import type { ProjectTimesheetDto } from "@japra/api-contract";
import { CheckCircle2, Edit3, Send } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { TIMESHEET_STATUS_TONE } from "../projectStatusMeta";

interface TimesheetsListPanelProps {
  timesheets: ProjectTimesheetDto[];
  actorId: string | null;
  isTrialTa: boolean;
  canManage: boolean;
  canApprove: boolean;
  readOnly: boolean;
  submitting: boolean;
  emptyMessage?: string;
  onEditDraft: (ts: ProjectTimesheetDto) => void;
  onSubmitTimesheet: (ts: ProjectTimesheetDto) => Promise<void>;
  onOpenReview: (ts: ProjectTimesheetDto) => void;
}

export function TimesheetsListPanel({
  timesheets,
  actorId,
  isTrialTa,
  canManage,
  canApprove,
  readOnly,
  submitting,
  emptyMessage = "No timesheets recorded yet.",
  onEditDraft,
  onSubmitTimesheet,
  onOpenReview,
}: TimesheetsListPanelProps) {
  return (
    <ErpTableShell
      head={
        <tr>
          <th className="px-4 py-3 text-left">Timesheet / Staff</th>
          <th className="px-4 py-3 text-left">Project &amp; Period</th>
          <th className="px-4 py-3 text-right">Billable / Total</th>
          <th className="px-4 py-3 text-left">Status &amp; Review</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {timesheets.length === 0 ? (
        <ErpTableEmptyRow colSpan={5} message={emptyMessage} />
      ) : (
        timesheets.map((ts) => {
          const isOwner = Boolean(actorId && ts.user_id === actorId);
          const isSelfSubmitter = Boolean(actorId && (ts.user_id === actorId || ts.submitted_by === actorId) && !isTrialTa);
          const canEdit = canManage && !readOnly && ["DRAFT", "REJECTED"].includes(ts.status) && isOwner;
          const canSubmit = canManage && !readOnly && ts.status === "DRAFT" && isOwner;
          const canReview = canApprove && !readOnly && ts.status === "SUBMITTED";

          return (
            <tr key={ts.id} className="hover:bg-surface-2/60">
              <td className="px-4 py-3">
                <p className="font-mono text-xs font-semibold text-ink">{ts.timesheet_number}</p>
                <p className="text-sm font-medium text-ink">{ts.worker_name}</p>
                <p className="text-[11px] text-muted">{ts.entries.length} activity rows</p>
              </td>
              <td className="px-4 py-3 text-xs text-ink">
                <p className="font-medium">
                  {ts.project_code} — {ts.project_name}
                </p>
                <p className="text-[11px] text-muted">
                  {formatDateId(ts.period_start)} to {formatDateId(ts.period_end)}
                </p>
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                <span className="font-semibold text-positive">{ts.billable_hours.toFixed(1)}h</span> /{" "}
                {ts.total_hours.toFixed(1)}h
                <div className="text-[11px] text-muted">{ts.non_billable_hours.toFixed(1)}h non-billable</div>
              </td>
              <td className="px-4 py-3">
                <div className="space-y-1">
                  <ErpStatusBadge tone={TIMESHEET_STATUS_TONE[ts.status]}>
                    {formatEnumLabel(ts.status)}
                  </ErpStatusBadge>
                  {ts.approval_sla ? (
                    <div>
                      <ErpSlaBadge sla={ts.approval_sla} showDueDate />
                    </div>
                  ) : null}
                  {ts.decision_notes ? (
                    <p className="text-[11px] text-muted">{ts.decision_notes}</p>
                  ) : null}
                </div>
              </td>
              <td className="px-4 py-3 text-right">
                <div className="inline-flex flex-wrap justify-end gap-1.5">
                  {canEdit ? (
                    <ErpButton size="xs" variant="secondary" disabled={submitting} onClick={() => onEditDraft(ts)}>
                      <Edit3 className="size-3.5" aria-hidden /> Edit
                    </ErpButton>
                  ) : null}
                  {canSubmit ? (
                    <ErpButton
                      size="xs"
                      variant="primary"
                      disabled={submitting}
                      onClick={() => void onSubmitTimesheet(ts)}
                    >
                      <Send className="size-3.5" aria-hidden /> Submit
                    </ErpButton>
                  ) : null}
                  {canReview ? (
                    <ErpButton
                      size="xs"
                      variant="cta"
                      disabled={submitting || isSelfSubmitter}
                      title={isSelfSubmitter ? "SoD: staff cannot approve own timesheet" : "Review & decide timesheet"}
                      onClick={() => onOpenReview(ts)}
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      {isSelfSubmitter ? "Self-Approval Blocked" : "Review"}
                    </ErpButton>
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
