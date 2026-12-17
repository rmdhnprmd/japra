import type {
  BankExportFormat,
  CreatePayrollRunPayload,
  HrAttendanceDto,
  HrEmployeeDto,
  HrLeaveRequestDto,
  HrWorkShiftDto,
  PayrollBatchDto,
  PayrollBatchesIndexDto,
  PayrollDisburseChannel,
  PayrollStatutoryConfigDto,
  PayrollStatutoryConfigResponseDto,
  PayslipDistributionResponseDto,
  PayslipPasswordMode,
  Pph21Mode,
  ResetStaffCredentialsPayload,
  ResetStaffCredentialsResponseDto,
  ThrPreviewResponseDto,
  UpdatePayrollStatutoryConfigPayload,
  UpsertEmployeePayload,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import {
  buildQueryString,
  downloadAttachmentBlobFile,
  patchJson,
  postJson,
  putJson,
} from "./helpers";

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
    payment_channel?: PayrollDisburseChannel;
    bank_export_format?: BankExportFormat;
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

export function downloadPayrollBankExport(
  batchId: string,
  format: BankExportFormat,
): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString({ format });
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/batches/${batchId}/bank-export${qs}`,
    `payroll-${format.toLowerCase()}-${batchId.slice(0, 8)}.csv`,
    "Failed to export bank mass transfer file.",
  );
}

export function confirmBankPayrollTransfer(
  batchId: string,
  payload: {
    manual_transfer_reference?: string;
    failed_item_ids?: string[];
    failure_reason?: string;
  },
  idempotencyKey?: string,
): Promise<ApiResponse<{ data: PayrollBatchDto }>> {
  return apiRequest<{ data: PayrollBatchDto }>(
    `/api/hr/payroll/batches/${batchId}/bank-transfer/confirm`,
    {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      body: JSON.stringify(payload),
    },
  );
}

export function downloadPayrollPayslipPdf(
  batchId: string,
  itemId: string,
  filenameHint = "payslip.pdf",
  passwordMode?: PayslipPasswordMode,
): Promise<{ ok: boolean; error?: string }> {
  const qs = passwordMode ? buildQueryString({ password_mode: passwordMode }) : "";
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/batches/${batchId}/items/${itemId}/payslip${qs}`,
    filenameHint,
    "Failed to download employee payslip PDF.",
  );
}

export function distributeBatchPayslips(
  batchId: string,
  payload: {
    channels: Array<"EMAIL" | "WHATSAPP">;
    item_ids?: string[];
    force_resend?: boolean;
    password_mode?: PayslipPasswordMode;
  },
  idempotencyKey?: string,
): Promise<ApiResponse<PayslipDistributionResponseDto>> {
  return apiRequest<PayslipDistributionResponseDto>(
    `/api/hr/payroll/batches/${batchId}/payslips/distribute`,
    {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      body: JSON.stringify(payload),
    },
  );
}

export function fetchPayslipDistributions(
  batchId: string,
): Promise<ApiResponse<PayslipDistributionResponseDto>> {
  return apiRequest<PayslipDistributionResponseDto>(
    `/api/hr/payroll/batches/${batchId}/payslips/distributions`,
  );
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

export function fetchPayrollStatutoryConfig(): Promise<
  ApiResponse<PayrollStatutoryConfigResponseDto>
> {
  return apiRequest<PayrollStatutoryConfigResponseDto>("/api/hr/payroll/statutory-config");
}

export function updatePayrollStatutoryConfig(
  payload: UpdatePayrollStatutoryConfigPayload,
): Promise<ApiResponse<{ data: PayrollStatutoryConfigDto }>> {
  return putJson<{ data: PayrollStatutoryConfigDto }>(
    "/api/hr/payroll/statutory-config",
    payload,
  );
}

export function fetchThrPreview(params: {
  branch_id?: string | null;
  period_year_month: string;
  thr_holiday_date: string;
  pph21_mode?: Pph21Mode;
  include_owner?: boolean;
}): Promise<ApiResponse<ThrPreviewResponseDto>> {
  const qs = buildQueryString({
    ...params,
    include_owner: params.include_owner === undefined ? undefined : params.include_owner ? "1" : "0",
  });
  return apiRequest<ThrPreviewResponseDto>(`/api/hr/payroll/thr-preview${qs}`);
}

export function downloadSippExport(params: {
  branch_id?: string | null;
  period_year_month: string;
  format: "csv" | "xlsx";
}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/exports/sipp${qs}`,
    `sipp-bpjs-tk-${params.period_year_month}.${params.format}`,
    "Failed to download SIPP BPJS TK export.",
  );
}

export function downloadEdabuExport(params: {
  branch_id?: string | null;
  period_year_month: string;
  format: "csv" | "xlsx";
}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/exports/edabu${qs}`,
    `edabu-bpjs-kes-${params.period_year_month}.${params.format}`,
    "Failed to download e-Dabu BPJS Kesehatan export.",
  );
}

export function downloadCoretaxEbupot21Export(params: {
  branch_id?: string | null;
  period_year_month: string;
  format: "csv" | "xlsx" | "xml";
}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/exports/coretax-ebupot21${qs}`,
    `coretax-ebupot21-${params.period_year_month}.${params.format}`,
    "Failed to download Coretax e-Bupot 21 export.",
  );
}

export function download1721A1Export(params: {
  branch_id?: string | null;
  tax_year: number;
  employee_id?: string | null;
  format: "csv" | "xlsx" | "xml";
}): Promise<{ ok: boolean; error?: string }> {
  const qs = buildQueryString(params);
  return downloadAttachmentBlobFile(
    `/api/hr/payroll/exports/1721-a1${qs}`,
    `1721-a1-${params.tax_year}.${params.format}`,
    "Failed to download 1721-A1 export.",
  );
}
