import type {
  BusinessUnitType,
  EntityType,
  ManagerLimitPreset,
  OnboardingStateDto,
  SampleDataPurgeResultDto,
  SodProfile,
} from "@japra/api-contract";
import { apiRequest } from "../apiClient";

export async function fetchOnboardingState() {
  return apiRequest<OnboardingStateDto>("/api/onboarding/state", { method: "GET" });
}

export async function saveOnboardingStep1(payload: {
  entity_type: EntityType;
  sod_profile?: SodProfile;
  is_single_approver_mode?: boolean;
  legal_name: string;
  display_name: string;
  slug: string;
  default_timezone: string;
  online_pin: string;
  auditor_email?: string;
  npwp?: string;
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-1", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function saveOnboardingStep2(payload: {
  name: string;
  unit_type: BusinessUnitType;
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-2", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function saveOnboardingStep3(payload: {
  name: string;
  code: string;
  address?: string;
  phone_number?: string;
  timezone: string;
  load_sample_data: boolean;
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-3", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function saveOnboardingStep4(payload: {
  enabled_addons: string[];
  active_roles: string[];
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-4", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function saveOnboardingStep5(payload: {
  preset: ManagerLimitPreset;
  branch_sla_business_days: number;
  ta_sla_business_days: number;
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-5", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function saveOnboardingStep6(payload: {
  skip?: boolean;
  invites?: Array<{
    full_name: string;
    auth_mode: "email" | "staff_id";
    email?: string;
    staff_id?: string;
    password?: string;
    pos_pin?: string;
    roles: string[];
  }>;
}) {
  return apiRequest<Record<string, unknown>>("/api/onboarding/step-6", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function launchWorkspace() {
  return apiRequest<Record<string, unknown>>("/api/onboarding/launch", {
    method: "POST",
  });
}

export async function purgeOnboardingSampleData() {
  return apiRequest<SampleDataPurgeResultDto>("/api/onboarding/sample-data", {
    method: "DELETE",
  });
}

