/**
 * Self-service 14-day Trial Sign-Up contracts (/signup).
 * Aligned with PRD 13 §1 (13-spesifikasi-signup-dan-wizard-onboarding.md)
 * and backend POST /api/auth/signup.
 */

export type PlanIntent = "trial" | "basic" | "business" | "enterprise" | "custom";

export type SignupErrorCode =
  | "EMAIL_ALREADY_REGISTERED_GLOBALLY"
  | "RATE_LIMIT_EXCEEDED"
  | "VALIDATION_ERROR"
  | "TURNSTILE_FAILED"
  | "API_UNAVAILABLE";

export interface SignupErrorPayload {
  httpStatus: number;
  code: SignupErrorCode;
  title: string;
  message: string;
  fieldErrors?: Partial<Record<"full_name" | "email" | "phone_number" | "password", string>>;
}

export interface TenantSignupInput {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  selectedPlanIntent: PlanIntent;
  turnstileToken?: string;
}

export interface TenantSignupSuccess {
  tenant: {
    id: string;
    slug: string;
    status: string;
    selectedPlanIntent: string;
    trialEndsAt?: string;
  };
  user: {
    id: string;
    fullName: string;
    email: string;
  };
  handoffCode: string;
  redirectPath: string;
}

export type TenantSignupOutcome =
  | { status: "signup_completed"; data: TenantSignupSuccess }
  | { status: "error"; error: SignupErrorPayload };

