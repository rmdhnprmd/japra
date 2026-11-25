import type {
  PlanIntent,
  SignupErrorPayload,
  TenantSignupSuccess,
} from "@/lib/auth/signupTypes";

export type SignupPreviewPresetId =
  | "signup-01"
  | "signup-01-business"
  | "signup-01-conflict"
  | "signup-01-rate-limit"
  | "signup-01-handoff";

export interface SignupPreviewPresetPatch {
  planIntent: PlanIntent;
  serverError: SignupErrorPayload | null;
  completed: TenantSignupSuccess | null;
}

const PREVIEW_CONFLICT_ERROR: SignupErrorPayload = {
  code: "EMAIL_ALREADY_REGISTERED_GLOBALLY",
  httpStatus: 409,
  title: "Use another work email",
  message:
    "Each email connects to one workspace (1 Email = 1 Tenant). Try another email, sign in to your existing account, or reset your password.",
};

const PREVIEW_RATE_LIMIT_ERROR: SignupErrorPayload = {
  code: "RATE_LIMIT_EXCEEDED",
  httpStatus: 429,
  title: "Too many sign-up attempts",
  message: "You have reached the sign-up limit for this connection. Wait a few minutes and try again.",
};

const PREVIEW_HANDOFF_SUCCESS: TenantSignupSuccess = {
  user: {
    id: "usr-preview-01",
    email: "budi@kopinusantara.co.id",
    fullName: "Budi Santoso",
  },
  tenant: {
    id: "tnt-preview-01",
    slug: "kopi-nusantara-trial",
    status: "trial",
    selectedPlanIntent: "trial",
    trialEndsAt: "2026-12-09T00:00:00Z",
  },
  handoffCode: "preview-60s-single-use",
  redirectPath: "/onboarding/welcome",
};

export function resolveSignupPreviewPreset(
  preset: SignupPreviewPresetId,
): SignupPreviewPresetPatch {
  switch (preset) {
    case "signup-01":
      return { planIntent: "trial", serverError: null, completed: null };
    case "signup-01-business":
      return { planIntent: "business", serverError: null, completed: null };
    case "signup-01-conflict":
      return { planIntent: "trial", serverError: PREVIEW_CONFLICT_ERROR, completed: null };
    case "signup-01-rate-limit":
      return { planIntent: "trial", serverError: PREVIEW_RATE_LIMIT_ERROR, completed: null };
    case "signup-01-handoff":
      return { planIntent: "trial", serverError: null, completed: PREVIEW_HANDOFF_SUCCESS };
  }
}
