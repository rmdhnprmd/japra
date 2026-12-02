"use client";

import type { HrEmployeeDto, HrWorkShiftDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { ShiftAssignFormCard } from "@/components/erp/hr/shifts/ShiftAssignFormCard";
import { ShiftsTable } from "@/components/erp/hr/shifts/ShiftsTable";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { fetchHrShifts, fetchHrStaff, upsertHrShifts } from "@/lib/workspace/workspaceClient";

export function ShiftsWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [shifts, setShifts] = useState<HrWorkShiftDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);

  const canManage = hasWorkspacePermission(context, "hr.manage_staff");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [sRes, staffRes] = await Promise.all([
        fetchHrShifts({ branch_id: branchParam }),
        fetchHrStaff(branchParam),
      ]);
      if (!isCurrent()) return;
      if (!sRes.ok || !sRes.data) {
        handleApiError(sRes.data, "Failed to load work shifts.");
        return;
      }
      setShifts(sRes.data.data);
      if (staffRes.ok && staffRes.data) {
        setEmployees(staffRes.data.data);
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSaveShift(payload: {
    employee_id: string;
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
  }) {
    return runMutation(
      () =>
        upsertHrShifts({
          ...(branchParam ? { branch_id: branchParam } : {}),
          shifts: [payload],
        }),
      {
        errorFallback: "Failed to save shift schedule.",
        successNotice: "Staff shift schedule saved.",
        onSuccess: reload,
      },
    );
  }

  return (
    <ErpListWorkspaceShell
      title="Weekly Branch Work Shifts"
      description="Schedule branch shifts for store, warehouse, and service staff."
      subNav={<HrSubNav />}
      feedback={feedback}
      beforeContent={
        canManage && employees.length > 0 ? (
          <ShiftAssignFormCard
            employees={employees}
            submitting={submitting}
            onSubmit={handleSaveShift}
          />
        ) : null
      }
      loading={loading}
      loadingMessage="Loading shift schedules..."
      className="space-y-6"
    >
      {shifts.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No shifts scheduled for this branch yet." />
        )
      ) : (
        <ShiftsTable shifts={shifts} />
      )}
    </ErpListWorkspaceShell>
  );
}
