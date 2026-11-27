"use client";

import type { HrEmployeeDto, HrWorkShiftDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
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
import { fetchHrShifts, fetchHrStaff, upsertHrShifts } from "@/lib/workspace/workspaceClient";

export function ShiftsWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [shifts, setShifts] = useState<HrWorkShiftDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftName, setShiftName] = useState("Morning Shift");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("17:00");

  const branchParam = resolveBranchParam(selectedScope);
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
        setEmployeeId((prev) => prev || staffRes.data?.data[0]?.id || "");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSaveShift(e: FormEvent) {
    e.preventDefault();
    if (!employeeId) return;
    await runMutation(
      () =>
        upsertHrShifts({
          ...(branchParam ? { branch_id: branchParam } : {}),
          shifts: [
            {
              employee_id: employeeId,
              shift_date: shiftDate,
              shift_name: shiftName.trim(),
              start_time: startTime,
              end_time: endTime,
            },
          ],
        }),
      {
        errorFallback: "Failed to save shift schedule.",
        onSuccess: async () => {
          feedback.setNotice("Staff shift schedule saved.");
          await reload();
        },
      },
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="HR & Scheduling"
        title="Weekly Branch Work Shifts"
        description="Schedule branch shifts for store, warehouse, and service staff."
      />
      <HrSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canManage && employees.length > 0 ? (
        <form onSubmit={handleSaveShift} className="grid gap-3 rounded-2xl border border-line bg-surface p-5 text-xs sm:grid-cols-6">
          <div>
            <label className="block font-medium text-ink">Employee</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-ink">Date</label>
            <input
              type="date"
              required
              value={shiftDate}
              onChange={(e) => setShiftDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">Shift Name</label>
            <input
              type="text"
              required
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">Start</label>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">End</label>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-ink"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden />
              <span>Assign</span>
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <ErpStatusBox message="Loading shift schedules..." />
      ) : shifts.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="No shifts scheduled for this branch yet." />
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3">Created By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-mono text-ink">{s.shift_date}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{s.employee_name ?? s.employee_id}</p>
                    <p className="font-mono text-[10.5px] text-muted">{s.employee_code}</p>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink">{s.shift_name}</td>
                  <td className="px-4 py-3 font-mono text-ink">
                    {s.start_time} – {s.end_time}
                  </td>
                  <td className="px-4 py-3 text-muted">{s.created_by_name ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
