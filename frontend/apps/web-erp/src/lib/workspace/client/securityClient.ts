import type {
  MfaSetupPayloadDto,
  MfaStepUpCredentialPayload,
  QuickNavSlotPreferenceDto,
} from "@japra/api-contract";
import { apiRequest, type ApiResponse } from "@/lib/apiClient";
import { patchJson, postJson } from "./helpers";

export interface UpdateProfileNamePayload {
  full_name: string;
}

export interface UpdateProfileNameResponse {
  status: string;
  full_name: string;
}

export interface UpdateProfileContactPayload {
  email?: string | null;
  phone_number?: string | null;
}

export interface UpdateProfileContactResponse {
  status: string;
  email: string | null;
  phone_number: string | null;
}

export interface ProfileAvatarResponse {
  status: string;
  has_avatar: boolean;
  avatar_data_url: string | null;
  avatar_updated_at: string | null;
}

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

export async function updateProfileName(
  payload: UpdateProfileNamePayload,
): Promise<ApiResponse<UpdateProfileNameResponse>> {
  return patchJson<UpdateProfileNameResponse>("/api/profile/security/name", payload);
}

export async function updateProfileContact(
  payload: UpdateProfileContactPayload,
): Promise<ApiResponse<UpdateProfileContactResponse>> {
  return patchJson<UpdateProfileContactResponse>("/api/profile/security/contact", payload);
}

export async function updateProfileAvatar(
  avatarDataUrl: string,
): Promise<ApiResponse<ProfileAvatarResponse>> {
  return postJson<ProfileAvatarResponse>("/api/profile/security/avatar", {
    avatar_data_url: avatarDataUrl,
  });
}

export async function deleteProfileAvatar(): Promise<ApiResponse<ProfileAvatarResponse>> {
  return apiRequest<ProfileAvatarResponse>("/api/profile/security/avatar", { method: "DELETE" });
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

export async function setupProfileMfa(
  stepUp?: MfaStepUpCredentialPayload,
): Promise<ApiResponse<MfaSetupPayloadDto>> {
  return postJson<MfaSetupPayloadDto>("/api/profile/security/mfa/setup", stepUp ?? {});
}

export async function enableProfileMfa(code: string): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/mfa/enable", { code });
}

export async function resetProfileMfa(
  stepUp: MfaStepUpCredentialPayload,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/mfa/reset", stepUp);
}

export async function updateProfileSignature(
  signatureDataUrl: string,
): Promise<ApiResponse<Record<string, unknown>>> {
  return postJson("/api/profile/security/signature", {
    signature_data_url: signatureDataUrl,
  });
}

export async function deleteProfileSignature(): Promise<ApiResponse<Record<string, unknown>>> {
  return apiRequest("/api/profile/security/signature", { method: "DELETE" });
}

export interface ProfileQuickNavResponse {
  status: string;
  quick_nav_slots: QuickNavSlotPreferenceDto[] | null;
}

export async function updateQuickNavPreferences(
  slots: QuickNavSlotPreferenceDto[],
): Promise<ApiResponse<ProfileQuickNavResponse>> {
  return apiRequest<ProfileQuickNavResponse>("/api/profile/security/quick-nav", {
    method: "PUT",
    body: JSON.stringify({ slots }),
  });
}

export async function resetQuickNavPreferences(): Promise<ApiResponse<ProfileQuickNavResponse>> {
  return apiRequest<ProfileQuickNavResponse>("/api/profile/security/quick-nav", {
    method: "DELETE",
  });
}
