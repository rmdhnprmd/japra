import type { MfaSetupPayloadDto } from "@japra/api-contract";
import type { ApiResponse } from "@/lib/apiClient";
import { postJson } from "./helpers";

export interface UpdateProfilePasswordPayload {
  current_password: string;
  new_password: string;
}

export interface UpdateProfilePosPinPayload {
  current_password: string;
  new_pos_pin: string;
}

export interface UpdateProfileOnlinePinPayload {
  mode: "change" | "reset";
  current_pin?: string;
  current_password?: string;
  new_online_pin: string;
}

export async function updateProfilePassword(
  payload: UpdateProfilePasswordPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/password", payload);
}

export async function updateProfilePosPin(
  payload: UpdateProfilePosPinPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/pos-pin", payload);
}

export async function updateProfileOnlinePin(
  payload: UpdateProfileOnlinePinPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/online-pin", payload);
}

export async function setupProfileMfa(): Promise<ApiResponse<MfaSetupPayloadDto>> {
  return postJson<MfaSetupPayloadDto>("/api/profile/security/mfa/setup");
}

export async function enableProfileMfa(code: string): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/mfa/enable", { code });
}
