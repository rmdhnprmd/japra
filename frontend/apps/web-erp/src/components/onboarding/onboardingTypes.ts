import type { BusinessUnitType, EntityType, ManagerLimitPreset, SodProfile } from "@japra/api-contract";

export type InviteAuthMode = "email" | "staff_id";

export interface Step1FormState {
  entityType: EntityType;
  sodProfile: SodProfile;
  isSingleApprover: boolean;
  legalName: string;
  displayName: string;
  slug: string;
  defaultTimezone: string;
  onlinePin: string;
  auditorEmail: string;
  npwp: string;
}

export interface Step2FormState {
  unitName: string;
  unitType: BusinessUnitType;
}

export interface Step3FormState {
  branchName: string;
  branchCode: string;
  branchAddress: string;
  branchPhone: string;
  branchTimezone: string;
  loadSampleData: boolean;
}

export interface Step4FormState {
  enabledAddons: string[];
  activeRoles: string[];
}

export interface Step5FormState {
  limitPreset: ManagerLimitPreset;
  branchSla: number;
  taSla: number;
}

export interface Step6FormState {
  inviteName: string;
  inviteAuthMode: InviteAuthMode;
  inviteEmail: string;
  inviteStaffId: string;
  inviteRole: string;
  invitePosPin: string;
}

export interface OnboardingFormState {
  step1: Step1FormState;
  step2: Step2FormState;
  step3: Step3FormState;
  step4: Step4FormState;
  step5: Step5FormState;
  step6: Step6FormState;
}

