"use client";

import type { HrEmployeeDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ShiftAssignFormCardProps {
  employees: HrEmployeeDto[];
  submitting: boolean;
  onSubmit: (payload: {
    employee_id: string;
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
  }) => Promise<boolean>;
}

export function ShiftAssignFormCard({
  employees,
  submitting,
  onSubmit,
}: ShiftAssignFormCardProps) {
  const [employeeId, setEmployeeId] = useState("");
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftName, setShiftName] = useState("Morning Shift");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("17:00");

  const selectedEmployeeId = employeeId || employees[0]?.id || "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId) return;
    await onSubmit({
      employee_id: selectedEmployeeId,
      shift_date: shiftDate,
      shift_name: shiftName.trim(),
      start_time: startTime,
      end_time: endTime,
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Assign Employee Shift" headerBorder={false}>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-6">
          <ErpFormField htmlFor="shift-employee" label="Employee">
            <ErpSelect
              id="shift-employee"
              value={selectedEmployeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField htmlFor="shift-date" label="Date">
            <ErpInput
              id="shift-date"
              type="date"
              required
              value={shiftDate}
              onChange={(e) => setShiftDate(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="shift-name" label="Shift Name">
            <ErpInput
              id="shift-name"
              type="text"
              required
              value={shiftName}
              onChange={(e) => setShiftName(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="shift-start" label="Start">
            <ErpInput
              id="shift-start"
              type="time"
              required
              mono
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField htmlFor="shift-end" label="End">
            <ErpInput
              id="shift-end"
              type="time"
              required
              mono
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </ErpFormField>
          <div className="flex items-end">
            <ErpButton type="submit" disabled={submitting} fullWidth>
              <Plus className="size-3.5" aria-hidden />
              <span>Assign</span>
            </ErpButton>
          </div>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
