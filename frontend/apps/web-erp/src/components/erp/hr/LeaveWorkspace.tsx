"use client";

import type { HrEmployeeDto, HrLeaveRequestDto } from "@japra/api-contract";
import { CheckCircle2, Plus, XCircle } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { hasWorkspacePermission, resolveBranchParam } from "@/components/erp/shared/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import {
  decideHrLeave,
  fetchHrLeaves,
  fetchHrStaff,
  submitHrLeave,
} from "@/lib/workspace/workspaceClient";

export function LeaveWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [leaves, setLeaves] = useState<HrLeaveRequestDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [leaveType, setLeaveType] = useState<HrLeaveRequestDto["leave_type"]>("ANNUAL");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const branchParam = resolveBranchParam(selectedScope);
  const canManage = hasWorkspacePermission(context, "hr.manage_staff");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [lRes, sRes] = await Promise.all([
        fetchHrLeaves({ branch_id: branchParam }),
        fetchHrStaff(branchParam),
      ]);
      if (!isCurrent()) return;
      if (!lRes.ok || !lRes.data) {
        handleApiError(lRes.data, "Failed to load leave requests.");
        return;
      }
      setLeaves(lRes.data.data);
      if (sRes.ok && sRes.data) {
        setEmployees(sRes.data.data);
        setEmployeeId((prev) => prev || sRes.data?.data[0]?.id || "");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSubmitLeave(e: FormEvent) {
    e.preventDefault();
    if (!employeeId) return;
    await runMutation(
      () =>
        submitHrLeave({
          ...(branchParam ? { branch_id: branchParam } : {}),
          employee_id: employeeId,
          leave_type: leaveType,
          start_date: startDate,
          end_date: endDate,
          reason: reason.trim(),
        }),
      {
        errorFallback: "Failed to submit leave request.",
        onSuccess: async () => {
          setReason("");
          feedback.setNotice("Leave request submitted.");
          await reload();
        },
      },
    );
  }

  async function handleDecision(leaveId: string, decision: "APPROVE" | "REJECT") {
    await runMutation(() => decideHrLeave(leaveId, { decision }), {
      errorFallback: "Failed to process leave decision.",
      onSuccess: async () => {
        feedback.setNotice(decision === "APPROVE" ? "Leave request approved." : "Leave request rejected.");
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="HR & Leave Quota"
        title="Leave Requests & Quota Approval"
        description="Submit annual, sick, or emergency leave with automatic quota checks and self-approval blocks."
      />
      <HrSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canManage && employees.length > 0 ? (
        <form onSubmit={handleSubmitLeave} className="grid gap-3 rounded-2xl border border-line bg-surface p-5 text-xs sm:grid-cols-6">
          <div>
            <label className="block font-medium text-ink">Employee</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.annual_leave_remaining}d left)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-ink">Leave Type</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as HrLeaveRequestDto["leave_type"])}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              <option value="ANNUAL">Annual</option>
              <option value="SICK">Sick</option>
              <option value="UNPAID">Unpaid</option>
              <option value="MATERNITY">Maternity</option>
              <option value="EMERGENCY">Emergency</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-ink">Start Date</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">End Date</label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">Reason *</label>
            <input
              type="text"
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Family matter or illness"
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Submit</span>
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading leave requests..." />
      ) : leaves.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No leave requests for this branch yet." />
        )
      ) : (
        <div className="space-y-3">
          {leaves.map((l) => (
            <div
              key={l.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-ink">
                  {l.employee_name ?? l.employee_id} · {l.leave_type} ({l.total_days}{" "}
                  {l.total_days === 1 ? "day" : "days"})
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-muted">
                  {l.start_date} to {l.end_date} · Annual quota left: {l.annual_leave_remaining}d ·{" "}
                  <strong className="text-ink">{l.status}</strong>
                </p>
                <p className="mt-1 text-muted">{l.reason}</p>
              </div>
              {canManage && l.status === "PENDING" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision(l.id, "APPROVE")}
                    className="inline-flex items-center gap-1 rounded-lg bg-positive px-3 py-1.5 font-semibold text-white"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDecision(l.id, "REJECT")}
                    className="inline-flex items-center gap-1 rounded-lg border border-danger px-3 py-1.5 font-semibold text-danger"
                  >
                    <XCircle className="size-3.5" aria-hidden />
                    <span>Reject</span>
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
