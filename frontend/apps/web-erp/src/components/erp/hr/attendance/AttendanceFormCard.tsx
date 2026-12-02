"use client";

import type { HrAttendanceDto, HrEmployeeDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface AttendanceFormCardProps {
  employees: HrEmployeeDto[];
  submitting: boolean;
  onSubmit: (payload: {
    employee_id: string;
    attendance_date: string;
    status: HrAttendanceDto["status"];
    overtime_hours: number;
  }) => Promise<boolean>;
}

export function AttendanceFormCard({
  employees,
  submitting,
  onSubmit,
}: AttendanceFormCardProps) {
  const [employeeId, setEmployeeId] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<HrAttendanceDto["status"]>("PRESENT");
  const [overtimeHours, setOvertimeHours] = useState("0");

  const selectedEmployeeId = employeeId || employees[0]?.id || "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId) return;
    await onSubmit({
      employee_id: selectedEmployeeId,
      attendance_date: attendanceDate,
      status,
      overtime_hours: Number(overtimeHours || "0"),
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Record Attendance" headerBorder={false}>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-5">
          <ErpFormField htmlFor="attendance-employee" label="Employee">
            <ErpSelect
              id="attendance-employee"
              value={selectedEmployeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_code})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="attendance-date" label="Date">
            <ErpInput
              id="attendance-date"
              type="date"
              required
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="attendance-status" label="Status">
            <ErpSelect
              id="attendance-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as HrAttendanceDto["status"])}
            >
              <option value="PRESENT">Present</option>
              <option value="LATE">Late</option>
              <option value="HALF_DAY">Half Day</option>
              <option value="SICK">Sick</option>
              <option value="LEAVE">Leave</option>
              <option value="ABSENT">Absent</option>
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="attendance-overtime" label="Overtime (Hours)">
            <ErpInput
              id="attendance-overtime"
              type="number"
              min={0}
              max={24}
              step="0.5"
              mono
              value={overtimeHours}
              onChange={(e) => setOvertimeHours(e.target.value)}
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton type="submit" disabled={submitting} fullWidth>
              <Plus className="size-3.5" aria-hidden />
              <span>Record</span>
            </ErpButton>
          </div>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
