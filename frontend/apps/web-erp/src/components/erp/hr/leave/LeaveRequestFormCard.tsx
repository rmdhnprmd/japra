"use client";

import type { HrEmployeeDto, HrLeaveRequestDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface LeaveRequestFormCardProps {
  employees: HrEmployeeDto[];
  submitting: boolean;
  onSubmit: (payload: {
    employee_id: string;
    leave_type: HrLeaveRequestDto["leave_type"];
    start_date: string;
    end_date: string;
    reason: string;
  }) => Promise<boolean>;
}

export function LeaveRequestFormCard({
  employees,
  submitting,
  onSubmit,
}: LeaveRequestFormCardProps) {
  const [employeeId, setEmployeeId] = useState("");
  const [leaveType, setLeaveType] = useState<HrLeaveRequestDto["leave_type"]>("ANNUAL");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");

  const selectedEmployeeId = employeeId || employees[0]?.id || "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId) return;
    const ok = await onSubmit({
      employee_id: selectedEmployeeId,
      leave_type: leaveType,
      start_date: startDate,
      end_date: endDate,
      reason: reason.trim(),
    });
    if (ok) {
      setReason("");
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Submit Leave Request" headerBorder={false}>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-6">
          <ErpFormField htmlFor="leave-employee" label="Employee">
            <ErpSelect
              id="leave-employee"
              value={selectedEmployeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.annual_leave_remaining}d left)
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="leave-type" label="Leave Type">
            <ErpSelect
              id="leave-type"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as HrLeaveRequestDto["leave_type"])}
            >
              <option value="ANNUAL">Annual</option>
              <option value="SICK">Sick</option>
              <option value="UNPAID">Unpaid</option>
              <option value="MATERNITY">Maternity</option>
              <option value="EMERGENCY">Emergency</option>
            </ErpSelect>
          </ErpFormField>

          <ErpFormField htmlFor="leave-start" label="Start Date">
            <ErpInput
              id="leave-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="leave-end" label="End Date">
            <ErpInput
              id="leave-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </ErpFormField>

          <ErpFormField htmlFor="leave-reason" label="Reason" required>
            <ErpInput
              id="leave-reason"
              type="text"
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Family matter or illness"
            />
          </ErpFormField>

          <div className="flex items-end">
            <ErpButton type="submit" disabled={submitting} fullWidth>
              <Plus className="size-3.5" aria-hidden />
              <span>Submit</span>
            </ErpButton>
          </div>
        </div>
      </ErpFormSectionCard>
    </form>
  );
}
