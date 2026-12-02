"use client";

import type { HrLeaveRequestDto } from "@japra/api-contract";
import { CheckCircle2, XCircle } from "lucide-react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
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
        <ErpDocumentCard
          key={leave.id}
          className="text-xs"
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-2 font-semibold text-ink">
              <span>
                {leave.employee_name ?? leave.employee_id} · {formatEnumLabel(leave.leave_type)} (
                {leave.total_days} {leave.total_days === 1 ? "day" : "days"})
              </span>
              <ErpStatusBadge
                tone={LEAVE_STATUS_TONES[leave.status] ?? "surface"}
                mono={false}
                className="text-[10.5px]"
              >
                {formatEnumLabel(leave.status)}
              </ErpStatusBadge>
            </span>
          }
          meta={
            <>
              <span className="block font-mono">
                {leave.start_date} to {leave.end_date} · Annual quota left:{" "}
                {leave.annual_leave_remaining}d
              </span>
              <span className="mt-1 block font-sans text-xs text-muted">{leave.reason}</span>
            </>
          }
          headerRight={
            canManage && leave.status === "PENDING" ? (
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
            ) : undefined
          }
        />
      ))}
    </div>
  );
}
