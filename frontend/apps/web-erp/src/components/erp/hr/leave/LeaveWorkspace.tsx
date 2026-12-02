"use client";

import type { HrEmployeeDto, HrLeaveRequestDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { LeaveRequestFormCard } from "@/components/erp/hr/leave/LeaveRequestFormCard";
import { LeaveRequestsList } from "@/components/erp/hr/leave/LeaveRequestsList";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  decideHrLeave,
  fetchHrLeaves,
  fetchHrStaff,
  submitHrLeave,
} from "@/lib/workspace/workspaceClient";

export function LeaveWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [leaves, setLeaves] = useState<HrLeaveRequestDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);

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
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSubmitLeave(payload: {
    employee_id: string;
    leave_type: HrLeaveRequestDto["leave_type"];
    start_date: string;
    end_date: string;
    reason: string;
  }) {
    return runMutation(
      () =>
        submitHrLeave({
          ...(branchParam ? { branch_id: branchParam } : {}),
          ...payload,
        }),
      {
        errorFallback: "Failed to submit leave request.",
        successNotice: "Leave request submitted.",
        onSuccess: reload,
      },
    );
  }

  async function handleDecision(leaveId: string, decision: "APPROVE" | "REJECT") {
    await runMutation(() => decideHrLeave(leaveId, { decision }), {
      errorFallback: "Failed to process leave decision.",
      successNotice: decision === "APPROVE" ? "Leave request approved." : "Leave request rejected.",
      onSuccess: reload,
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Leave Requests & Quota Approval"
      description="Submit annual, sick, or emergency leave with automatic quota checks and self-approval blocks."
      subNav={<HrSubNav />}
      feedback={feedback}
      beforeContent={
        canManage && employees.length > 0 ? (
          <LeaveRequestFormCard
            employees={employees}
            submitting={submitting}
            onSubmit={handleSubmitLeave}
          />
        ) : null
      }
      loading={loading}
      loadingMessage="Loading leave requests..."
      className="space-y-6"
    >
      {leaves.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No leave requests for this branch yet." />
        )
      ) : (
        <LeaveRequestsList
          leaves={leaves}
          canManage={canManage}
          submitting={submitting}
          onDecision={handleDecision}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
