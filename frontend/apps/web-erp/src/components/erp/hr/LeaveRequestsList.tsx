"use client";

import type { HrLeaveRequestDto } from "@japra/api-contract";
import { CheckCircle2, XCircle } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";

const LEAVE_STATUS_TONES: Record<HrLeaveRequestDto["status"], ErpStatusBadgeTone> = {
  APPROVED: "mint",
  REJECTED: "danger",
  PENDING: "warning",
};

interface LeaveRequestsListProps {
  leaves: HrLeaveRequestDto[];
  canManage: boolean;
  submitting: boolean;
  onDecision: (leaveId: string, decision: "APPROVE" | "REJECT") => Promise<void>;
}

export function LeaveRequestsList({
  leaves,
  canManage,
  submitting,
  onDecision,
}: LeaveRequestsListProps) {
  return (
    <div className="space-y-3">
      {leaves.map((leave) => (
        <div
          key={leave.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 text-xs"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-ink">
                {leave.employee_name ?? leave.employee_id} · {formatEnumLabel(leave.leave_type)} (
                {leave.total_days} {leave.total_days === 1 ? "day" : "days"})
              </p>
              <ErpStatusBadge
                tone={LEAVE_STATUS_TONES[leave.status] ?? "surface"}
                mono={false}
                className="text-[10.5px]"
              >
                {formatEnumLabel(leave.status)}
              </ErpStatusBadge>
            </div>
            <p className="font-mono text-[11px] text-muted">
              {leave.start_date} to {leave.end_date} · Annual quota left:{" "}
              {leave.annual_leave_remaining}d
            </p>
            <p className="text-muted">{leave.reason}</p>
          </div>
          {canManage && leave.status === "PENDING" ? (
            <div className="flex gap-2">
              <ErpButton
                variant="positive"
                size="sm"
                disabled={submitting}
                onClick={() => onDecision(leave.id, "APPROVE")}
              >
                <CheckCircle2 className="size-3.5" aria-hidden />
                <span>Approve</span>
              </ErpButton>
              <ErpButton
                variant="danger"
                size="sm"
                disabled={submitting}
                onClick={() => onDecision(leave.id, "REJECT")}
              >
                <XCircle className="size-3.5" aria-hidden />
                <span>Reject</span>
              </ErpButton>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
