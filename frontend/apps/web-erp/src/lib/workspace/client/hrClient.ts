import type {
  CreatePayrollRunPayload,
  HrAttendanceDto,
  HrEmployeeDto,
  HrLeaveRequestDto,
  HrWorkShiftDto,
  PayrollBatchDto,
  PayrollBatchesIndexDto,
  ResetStaffCredentialsPayload,
  ResetStaffCredentialsResponseDto,
  UpsertEmployeePayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, patchJson, postJson } from "./helpers";

export interface HrStaffListDto {
  data: HrEmployeeDto[];
  salary_access_restricted: boolean;
}

export function fetchHrStaff(branchId?: string | null): Promise<ApiResponse<HrStaffListDto>> {
  return apiRequest<HrStaffListDto>(`/api/hr/staff${buildQueryString({ branch_id: branchId })}`);
}

export function createHrEmployee(
  payload: UpsertEmployeePayload,
): Promise<ApiResponse<{ data: HrEmployeeDto }>> {
  return postJson<{ data: HrEmployeeDto }>("/api/hr/staff", payload);
}

export function updateHrEmployee(
  employeeId: string,
  payload: Partial<UpsertEmployeePayload>,
): Promise<ApiResponse<{ data: HrEmployeeDto }>> {
  return patchJson<{ data: HrEmployeeDto }>(`/api/hr/staff/${employeeId}`, payload);
}

export function resetStaffCredentials(
  employeeId: string,
  payload: ResetStaffCredentialsPayload,
): Promise<ApiResponse<ResetStaffCredentialsResponseDto>> {
  return postJson<ResetStaffCredentialsResponseDto>(
    `/api/hr/staff/${employeeId}/reset-credentials`,
    payload,
  );
}

export function fetchHrAttendances(params?: {
  branch_id?: string | null;
  date_from?: string;
  date_to?: string;
  employee_id?: string;
}): Promise<ApiResponse<{ data: HrAttendanceDto[] }>> {
  return apiRequest<{ data: HrAttendanceDto[] }>(
    `/api/hr/attendance${buildQueryString(params ?? {})}`,
  );
}

export function recordHrAttendance(payload: {
  branch_id?: string | null;
  source?: "MANUAL" | "CSV_IMPORT" | "TIMESHEET";
  records: Array<{
    employee_id: string;
    attendance_date: string;
    status: "PRESENT" | "LATE" | "ABSENT" | "LEAVE" | "SICK" | "HALF_DAY";
    clock_in_at?: string | null;
    clock_out_at?: string | null;
    overtime_hours?: number;
    notes?: string | null;
  }>;
}): Promise<ApiResponse<{ data: HrAttendanceDto[] }>> {
  return postJson<{ data: HrAttendanceDto[] }>("/api/hr/attendance", payload);
}

export function verifyHrAttendance(
  attendanceId: string,
): Promise<ApiResponse<{ data: HrAttendanceDto }>> {
  return postJson<{ data: HrAttendanceDto }>(`/api/hr/attendance/${attendanceId}/verify`);
}

export function fetchHrShifts(params?: {
  branch_id?: string | null;
  date_from?: string;
  date_to?: string;
}): Promise<ApiResponse<{ data: HrWorkShiftDto[] }>> {
  return apiRequest<{ data: HrWorkShiftDto[] }>(`/api/hr/shifts${buildQueryString(params ?? {})}`);
}

export function upsertHrShifts(payload: {
  branch_id?: string | null;
  shifts: Array<{
    employee_id: string;
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
    notes?: string | null;
  }>;
}): Promise<ApiResponse<{ data: HrWorkShiftDto[] }>> {
  return postJson<{ data: HrWorkShiftDto[] }>("/api/hr/shifts", payload);
}

export function updateHrShift(
  shiftId: string,
  payload: Partial<{
    shift_date: string;
    shift_name: string;
    start_time: string;
    end_time: string;
    notes: string | null;
  }>,
): Promise<ApiResponse<{ data: HrWorkShiftDto }>> {
  return patchJson<{ data: HrWorkShiftDto }>(`/api/hr/shifts/${shiftId}`, payload);
}

export function fetchHrLeaves(params?: {
  branch_id?: string | null;
  status?: string;
}): Promise<ApiResponse<{ data: HrLeaveRequestDto[] }>> {
  return apiRequest<{ data: HrLeaveRequestDto[] }>(`/api/hr/leave${buildQueryString(params ?? {})}`);
}

export function submitHrLeave(payload: {
  branch_id?: string | null;
  employee_id: string;
  leave_type: "ANNUAL" | "SICK" | "UNPAID" | "MATERNITY" | "EMERGENCY";
  start_date: string;
  end_date: string;
  reason: string;
}): Promise<ApiResponse<{ data: HrLeaveRequestDto }>> {
  return postJson<{ data: HrLeaveRequestDto }>("/api/hr/leave", payload);
}

export function decideHrLeave(
  leaveId: string,
  payload: { decision: "APPROVE" | "REJECT"; decision_notes?: string | null },
): Promise<ApiResponse<{ data: HrLeaveRequestDto }>> {
  return postJson<{ data: HrLeaveRequestDto }>(`/api/hr/leave/${leaveId}/decide`, payload);
}

export function fetchPayrollBatches(params?: {
  branch_id?: string | null;
  period_year_month?: string;
  batch_scope?: string;
  status?: string;
}): Promise<ApiResponse<PayrollBatchesIndexDto>> {
  return apiRequest<PayrollBatchesIndexDto>(
    `/api/hr/payroll/batches${buildQueryString(params ?? {})}`,
  );
}

export function fetchPayrollBatch(
  batchId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ data: PayrollBatchDto }>> {
  return apiRequest<{ data: PayrollBatchDto }>(
    `/api/hr/payroll/batches/${batchId}${buildQueryString({ branch_id: branchId })}`,
  );
}

export function createPayrollRun(
  payload: CreatePayrollRunPayload,
  idempotencyKey?: string,
): Promise<ApiResponse<{ run_group_id: string; data: PayrollBatchDto[] }>> {
  return apiRequest<{ run_group_id: string; data: PayrollBatchDto[] }>("/api/hr/payroll/batches", {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    body: JSON.stringify(payload),
  });
}

export function submitPayrollBatch(
  batchId: string,
  branchId?: string | null,
): Promise<ApiResponse<{ data: PayrollBatchDto; sod_routing: string }>> {
  return postJson<{ data: PayrollBatchDto; sod_routing: string }>(
    `/api/hr/payroll/batches/${batchId}/submit`,
    branchId ? { branch_id: branchId } : {},
  );
}

export function verifyPayrollBatch(
  batchId: string,
  branchId?: string | null,
  idempotencyKey?: string,
): Promise<ApiResponse<{ data: PayrollBatchDto; approval_item_id: string }>> {
  return apiRequest<{ data: PayrollBatchDto; approval_item_id: string }>(
    `/api/hr/payroll/batches/${batchId}/verify`,
    {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      body: JSON.stringify(branchId ? { branch_id: branchId } : {}),
    },
  );
}

export function disbursePayrollBatch(
  batchId: string,
  payload: {
    cash_bank_account_id: string;
    posting_date?: string;
    payment_channel?: "XENPAYOUTS" | "BANK_TRANSFER";
    failed_employee_ids?: string[];
    notes?: string;
  },
  idempotencyKey?: string,
): Promise<ApiResponse<{ data: PayrollBatchDto }>> {
  return apiRequest<{ data: PayrollBatchDto }>(`/api/hr/payroll/batches/${batchId}/disburse`, {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
    body: JSON.stringify(payload),
  });
}

export function retryFailedPayrollPayouts(
  batchId: string,
  payload: {
    updates?: Array<{
      payout_item_id: string;
      bank_code?: string;
      bank_account_number?: string;
      bank_account_holder?: string;
    }>;
    notes?: string;
  },
  idempotencyKey?: string,
): Promise<ApiResponse<{ data: PayrollBatchDto; retried_count: number }>> {
  return apiRequest<{ data: PayrollBatchDto; retried_count: number }>(
    `/api/hr/payroll/batches/${batchId}/retry-failed-payouts`,
    {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      body: JSON.stringify(payload),
    },
  );
}
