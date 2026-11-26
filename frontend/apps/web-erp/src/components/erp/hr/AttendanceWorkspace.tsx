"use client";

import type { HrAttendanceDto, HrEmployeeDto } from "@japra/api-contract";
import { CheckCircle2, Plus } from "lucide-react";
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
  fetchHrAttendances,
  fetchHrStaff,
  recordHrAttendance,
  verifyHrAttendance,
} from "@/lib/workspace/workspaceClient";

export function AttendanceWorkspace() {
  const { context, selectedScope } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const { submitting, runMutation } = useErpMutation(feedback);

  const [records, setRecords] = useState<HrAttendanceDto[]>([]);
  const [employees, setEmployees] = useState<HrEmployeeDto[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<"PRESENT" | "LATE" | "ABSENT" | "LEAVE" | "SICK" | "HALF_DAY">("PRESENT");
  const [overtimeHours, setOvertimeHours] = useState("0");
  const [notes, setNotes] = useState("");

  const branchParam = resolveBranchParam(selectedScope);
  const canManage = hasWorkspacePermission(context, "hr.manage_staff");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [attRes, staffRes] = await Promise.all([
        fetchHrAttendances({ branch_id: branchParam }),
        fetchHrStaff(branchParam),
      ]);
      if (!isCurrent()) return;
      if (!attRes.ok || !attRes.data) {
        handleApiError(attRes.data, "Gagal memuat daftar absensi.");
        return;
      }
      setRecords(attRes.data.data);
      if (staffRes.ok && staffRes.data) {
        setEmployees(staffRes.data.data);
        setEmployeeId((prev) => prev || staffRes.data?.data[0]?.id || "");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleRecord(e: FormEvent) {
    e.preventDefault();
    if (!employeeId) return;
    await runMutation(
      () =>
        recordHrAttendance({
          ...(branchParam ? { branch_id: branchParam } : {}),
          source: "MANUAL",
          records: [
            {
              employee_id: employeeId,
              attendance_date: attendanceDate,
              status,
              overtime_hours: Number(overtimeHours || "0"),
              notes: notes.trim() || null,
            },
          ],
        }),
      {
        errorFallback: "Gagal mencatat absensi harian.",
        onSuccess: async () => {
          setNotes("");
          feedback.setNotice("Absensi harian berhasil dicatat.");
          await reload();
        },
      },
    );
  }

  async function handleVerify(attendanceId: string) {
    await runMutation(() => verifyHrAttendance(attendanceId), {
      errorFallback: "Gagal memverifikasi absensi.",
      onSuccess: async () => {
        feedback.setNotice("Catatan absensi berhasil diverifikasi.");
        await reload();
      },
    });
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="HR & Timekeeping"
        title="Daily Attendance & Overtime Verification"
        description="Pencatatan kehadiran harian cabang, lembur, dan verifikasi supervisor sebelum kalkulasi payroll."
      />
      <HrSubNav />
      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      {canManage && employees.length > 0 ? (
        <form onSubmit={handleRecord} className="grid gap-3 rounded-2xl border border-line bg-surface p-5 text-xs sm:grid-cols-5">
          <div>
            <label className="block font-medium text-ink">Karyawan</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-ink">Tanggal</label>
            <input
              type="date"
              required
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            />
          </div>
          <div>
            <label className="block font-medium text-ink">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as HrAttendanceDto["status"])}
              className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
            >
              <option value="PRESENT">PRESENT (Hadir)</option>
              <option value="LATE">LATE (Terlambat)</option>
              <option value="HALF_DAY">HALF_DAY</option>
              <option value="SICK">SICK</option>
              <option value="LEAVE">LEAVE</option>
              <option value="ABSENT">ABSENT</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-ink">Lembur (Jam)</label>
            <input
              type="number"
              min={0}
              max={24}
              step="0.5"
              value={overtimeHours}
              onChange={(e) => setOvertimeHours(e.target.value)}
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
              <span>Catat</span>
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <ErpStatusBox message="Memuat data kehadiran..." />
      ) : records.length === 0 ? (
        feedback.errorMessage || feedback.blockPayload ? null : (
          <ErpStatusBox message="Belum ada catatan absensi pada cabang ini." />
        )
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-surface-2/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Status &amp; Lembur</th>
                <th className="px-4 py-3">Verifikasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {records.map((rec) => (
                <tr key={rec.id}>
                  <td className="px-4 py-3 font-mono text-ink">{rec.attendance_date}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{rec.employee_name ?? rec.employee_id}</p>
                    <p className="font-mono text-[10.5px] text-muted">{rec.employee_code}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                      {rec.status}
                    </span>
                    <span className="ml-2 font-mono text-muted">OT {rec.overtime_hours}j</span>
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {rec.verified_at ? (
                      <span className="font-mono text-positive">
                        Verified ({rec.verified_by_name ?? "-"})
                      </span>
                    ) : (
                      <span className="font-mono text-warning">Pending Verify</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && !rec.verified_at ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleVerify(rec.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-positive/50 px-2.5 py-1 text-[11px] font-semibold text-positive"
                      >
                        <CheckCircle2 className="size-3" aria-hidden />
                        <span>Verify</span>
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
