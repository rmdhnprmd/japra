import type { OnboardingStateDto } from "@japra/api-contract";
import type {
  OnboardingFormState,
  Step1FormState,
  Step3FormState,
  Step6FormState,
} from "./onboardingTypes";

export function clampInitialStep(initialStep?: number): number {
  return initialStep && initialStep >= 1 && initialStep <= 7 ? initialStep : 1;
}

export function extractApiError(
  data: Record<string, unknown>,
  fallback: string,
  preferUserMessage = false,
): string {
  const primary = preferUserMessage ? data.user_message : data.message;
  const secondary = preferUserMessage ? data.message : data.user_message;
  return String(primary ?? secondary ?? fallback);
}

export function hydrateFormFromDto(
  prev: OnboardingFormState,
  dto: OnboardingStateDto,
): OnboardingFormState {
  const nextAddons = dto.business_unit
    ? dto.business_unit.catalog.default_addons
    : prev.step4.enabledAddons;
  const nextRoles =
    dto.branch && dto.branch.active_roles.length > 0
      ? dto.branch.active_roles
      : dto.business_unit
        ? dto.business_unit.catalog.default_roles
        : prev.step4.activeRoles;

  return {
    ...prev,
    step1: {
      ...prev.step1,
      entityType: dto.tenant.entity_type,
      sodProfile: dto.tenant.sod_profile,
      isSingleApprover: dto.is_single_approver_mode,
      legalName: dto.tenant.legal_name,
      displayName: dto.tenant.display_name,
      slug: dto.tenant.slug,
      defaultTimezone: dto.tenant.default_timezone,
      auditorEmail: dto.tenant.auditor_email ?? "",
    },
    step2: dto.business_unit
      ? {
          unitName: dto.business_unit.name,
          unitType: dto.business_unit.unit_type,
        }
      : prev.step2,
    step3: dto.branch
      ? {
          ...prev.step3,
          branchName: dto.branch.name,
          branchCode: dto.branch.code,
          branchAddress: dto.branch.address ?? "",
          branchPhone: dto.branch.phone_number ?? "",
          branchTimezone: dto.branch.timezone,
        }
      : prev.step3,
    step4: {
      enabledAddons: nextAddons,
      activeRoles: nextRoles,
    },
  };
}

export function buildStep1Payload(step1: Step1FormState) {
  return {
    entity_type: step1.entityType,
    sod_profile: step1.entityType === "PT" ? ("STRICT" as const) : step1.sodProfile,
    is_single_approver_mode:
      step1.entityType === "UMKM" && step1.sodProfile === "LIGHT"
        ? step1.isSingleApprover
        : false,
    legal_name: step1.legalName,
    display_name: step1.displayName,
    slug: step1.slug,
    default_timezone: step1.defaultTimezone,
    online_pin: step1.onlinePin,
    auditor_email: step1.auditorEmail.trim() || undefined,
    npwp: step1.npwp.trim() || undefined,
  };
}

export function buildStep3Payload(step3: Step3FormState) {
  return {
    name: step3.branchName,
    code: step3.branchCode,
    address: step3.branchAddress.trim() || undefined,
    phone_number: step3.branchPhone.trim() || undefined,
    timezone: step3.branchTimezone,
    load_sample_data: step3.loadSampleData,
  };
}

export function buildStep6Payload(step6: Step6FormState, skip: boolean) {
  if (skip) {
    return { skip: true };
  }

  return {
    skip: false,
    invites: step6.inviteName.trim()
      ? [
          {
            full_name: step6.inviteName.trim(),
            auth_mode: step6.inviteAuthMode,
            email: step6.inviteAuthMode === "email" ? step6.inviteEmail.trim() : undefined,
            staff_id: step6.inviteAuthMode === "staff_id" ? step6.inviteStaffId.trim() : undefined,
            pos_pin: step6.inviteAuthMode === "staff_id" ? step6.invitePosPin.trim() : undefined,
            roles: [step6.inviteRole],
          },
        ]
      : [],
  };
}

