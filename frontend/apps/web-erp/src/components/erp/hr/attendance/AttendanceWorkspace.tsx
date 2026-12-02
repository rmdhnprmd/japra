"use client";

import type { HrAttendanceDto, HrEmployeeDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { AttendanceFormCard } from "@/components/erp/hr/attendance/AttendanceFormCard";
import { AttendanceTable } from "@/components/erp/hr/attendance/AttendanceTable";
import { HrSubNav } from "@/components/erp/hr/HrSubNav";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { hasWorkspacePermission } from "@/components/erp/shared/utils/erpPermissions";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  fetchHrAttendances,
  fetchHrStaff,
  recordHrAttendance,
  verifyHrAttendance,
} from "@/lib/workspace/workspaceClient";

export function AttendanceWorkspace() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [records, setRecords] = useState<HrAttendanceDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);

  const canManage = hasWorkspacePermission(context, "hr.manage_staff");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [attRes, staffRes] = await Promise.all([
        fetchHrAttendances({ branch_id: branchParam }),
        fetchHrStaff(branchParam),
      ]);
      if (!isCurrent()) return;
      if (!attRes.ok || !attRes.data) {
        handleApiError(attRes.data, "Failed to load attendance records.");
        return;
      }
      setRecords(attRes.data.data);
      if (staffRes.ok && staffRes.data) {
        setEmployees(staffRes.data.data);
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleRecord(payload: {
    employee_id: string;
    attendance_date: string;
    status: HrAttendanceDto["status"];
    overtime_hours: number;
  }) {
    return runMutation(
      () =>
        recordHrAttendance({
          ...(branchParam ? { branch_id: branchParam } : {}),
          source: "MANUAL",
          records: [
            {
              ...payload,
              notes: null,
            },
          ],
        }),
      {
        errorFallback: "Failed to record daily attendance.",
        successNotice: "Daily attendance recorded.",
        onSuccess: reload,
      },
    );
  }

  async function handleVerify(attendanceId: string) {
    await runMutation(() => verifyHrAttendance(attendanceId), {
      errorFallback: "Failed to verify attendance.",
      successNotice: "Attendance record verified.",
      onSuccess: reload,
    });
  }

  return (
    <ErpListWorkspaceShell
      title="Daily Attendance & Overtime Verification"
      description="Record daily branch attendance, log overtime, and verify entries before payroll runs."
      subNav={<HrSubNav />}
      feedback={feedback}
      beforeContent={
        canManage && employees.length > 0 ? (
          <AttendanceFormCard
            employees={employees}
            submitting={submitting}
            onSubmit={handleRecord}
          />
        ) : null
      }
      loading={loading}
      loadingMessage="Loading attendance records..."
      className="space-y-6"
    >
      {records.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No attendance records for this branch yet." />
        )
      ) : (
        <AttendanceTable
          records={records}
          canManage={canManage}
          submitting={submitting}
          onVerify={(id) => void handleVerify(id)}
        />
      )}
    </ErpListWorkspaceShell>
  );
}
