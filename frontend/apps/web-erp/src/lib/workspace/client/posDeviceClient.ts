import type {
  PosDeviceDto,
  PosPairDeviceResultDto,
  PosQuotaLeaseDto,
  PosShiftDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { buildQueryString, postJson } from "./helpers";

export function issuePosHandoffTicket(): Promise<
  ApiResponse<{
    handoff_code: string;
    expires_in_seconds: number;
    redirect_url: string;
  }>
> {
  return postJson("/api/auth/pos-handoff");
}

export function fetchPosDevices(branchId?: string | null): Promise<
  ApiResponse<{
    data: PosDeviceDto[];
    meta: {
      max_pos_devices_per_branch: number | null;
      subscription_tier: string;
      xendit_enabled: boolean;
    };
  }>
> {
  const qs = buildQueryString({ branch_id: branchId });
  return apiRequest(`/api/pos/devices${qs}`, { method: "GET" });
}

export function pairPosDevice(payload: {
  branch_id?: string | null;
  device_name: string;
  device_fingerprint: string;
  device_public_key: string;
  app_version?: string;
  manager_pin?: string;
  online_pin?: string;
}): Promise<ApiResponse<{ data: PosPairDeviceResultDto }>> {
  return postJson("/api/pos/devices/pair", payload);
}

export function provisionPosSandbox(branchId?: string | null): Promise<
  ApiResponse<{
    data: { device: PosDeviceDto; quota_lease: PosQuotaLeaseDto };
  }>
> {
  return postJson("/api/pos/devices/sandbox", branchId ? { branch_id: branchId } : {});
}

export function rotatePosDeviceEoek(
  deviceId: string,
): Promise<ApiResponse<{ data: { device: PosDeviceDto; eoek: string } }>> {
  return postJson(`/api/pos/devices/${deviceId}/rotate-eoek`);
}

export function forceDecommissionPosDevice(
  deviceId: string,
  payload: { online_pin: string; reason: string; expected_unreconciled_cash?: number },
): Promise<ApiResponse<{ data: { device: PosDeviceDto; adhoc_opname_id: string } }>> {
  return postJson(`/api/pos/devices/${deviceId}/force-decommission`, payload);
}

export function forceClosePosDeviceShift(
  deviceId: string,
  payload: {
    actual_closing_cash: number;
    variance_resolution?: "EXPENSE_OR_OVERAGE" | "STAFF_RECEIVABLE";
    notes?: string;
  },
): Promise<ApiResponse<{ data: PosShiftDto; approval_item_id: string | null }>> {
  return postJson(`/api/pos/devices/${deviceId}/force-close-shift`, payload);
}
