import type {
  AuthErrorPayload,
  MfaChallengeContext,
  PostLoginRoutingResult,
  TwoFactorSetupContext,
} from "../types";

const DEMO_TOTP_SECRET = "JPRX-7K2M-9Q4L-V8TA";

export const DEMO_RECOVERY_CODES: readonly string[] = [
  "JPR-8492-A1",
  "JPR-3105-B7",
  "JPR-6729-C4",
  "JPR-1940-D8",
  "JPR-5283-E2",
  "JPR-9041-F6",
  "JPR-4378-G3",
  "JPR-7612-H5",
  "JPR-2854-J0",
  "JPR-6034-K9",
];

export const DEFAULT_MFA_CHALLENGE: MfaChallengeContext = {
  identifier: "rina.kusuma@kopinusantara.co.id",
  roleLabel: "Tenant Admin",
  tenantSlug: "kopi-nusantara",
  tenantName: "Kopi Nusantara HQ",
  passkeyAvailable: true,
};

export const DEFAULT_MFA_SETUP_NUDGE: TwoFactorSetupContext = {
  identifier: "budi@kopinusantara.co.id",
  tenantSlug: "kopi-nusantara",
  mode: "trial_soft_nudge",
  totpSecret: DEMO_TOTP_SECRET,
  otpAuthUri:
    "otpauth://totp/JapraERP%3Abudi%40kopinusantara.co.id?secret=JPRX7K2M9Q4LV8TA&issuer=JapraERP&algorithm=SHA1&digits=6&period=30",
  issuerAccount: "JapraERP (kopi-nusantara)",
  recoveryCodes: DEMO_RECOVERY_CODES,
};

export const PRESET_ERRORS = {
  ssoNotProvisioned: {
    httpStatus: 403,
    code: "SSO_USER_NOT_PROVISIONED",
    title: "SSO account not provisioned",
    message:
      "Your SSO account is not registered in this workspace. Ask your Tenant Admin to add you under Workspace > Members (Zero JIT auto-provisioning).",
  },
  rateLimitExceeded: (staffId = "KASIR-01", tenantSlug = "kopi-nusantara") => ({
    httpStatus: 429,
    code: "RATE_LIMIT_EXCEEDED",
    title: "Too many failed attempts (5/5)",
    message:
      "Sign-in is temporarily locked after 5 failed tries for this staff account, workspace, and IP. Other branch terminals are unaffected. Try again in 15 minutes or request a temporary credential.",
    metaLabel: "Scope: identifier + tenant_slug + IP",
    metaValue: `${staffId} · ${tenantSlug}`,
  }),
  hardSuspended: {
    httpStatus: 403,
    code: "SUBSCRIPTION_HARD_SUSPENDED",
    title: "Workspace or branch access blocked",
    message:
      "Access temporarily unavailable. Your organization's workspace or assigned branch is currently inactive. Please contact your Tenant Admin.",
    metaLabel: "PRD 12 §2.3 · Blocks all branch roles",
    metaValue: "Hard Suspended / Archived",
  },
  mfaSetupWithCooling: {
    httpStatus: 403,
    code: "MFA_SETUP_REQUIRED",
    title: "2FA Required Before Executing Sensitive Action",
    message:
      "Activating paid plans, single-owner overrides, loosening Hard Cap, reopening closed periods, POS Force Decommission, or downgrading SoD requires active TOTP or Passkey 2FA.",
    allowsMfaSetup: true,
    pinCooling: {
      code: "PIN_RESET_COOLING_PERIOD_ACTIVE",
      remainingLabel: "23h 41m left",
      description:
        "24h cooling guard active after Online PIN reset (blocks Approval/Hard Cap relaxation, Period Reopen, Force Decommission/Purge, & CV SoD downgrade). Regular POS & invoice operations continue normally.",
    },
  },
} as const satisfies {
  ssoNotProvisioned: AuthErrorPayload;
  rateLimitExceeded: (staffId?: string, tenantSlug?: string) => AuthErrorPayload;
  hardSuspended: AuthErrorPayload;
  mfaSetupWithCooling: AuthErrorPayload;
};

/** Simulates network latency for mock auth endpoints. */
export function pause(ms = 320): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Builds a standardized post-login routing payload with the Host-Only session cookie name. */
export function createRoutingResult(
  routing: Omit<PostLoginRoutingResult, "sessionCookieName">,
): PostLoginRoutingResult {
  return {
    ...routing,
    sessionCookieName: "japra_erp_session",
  };
}

/** Builds the mock post-login routing payload when skipping 2FA in 14-day trial mode. */
export function createTrialSkipRouting(identifier: string): PostLoginRoutingResult {
  return createRoutingResult({
    destinationPath: "/dashboard",
    destinationLabel: "app.japra.com/dashboard",
    roleLabel: "Tenant Admin (14-Day Trial)",
    identifier,
    tenantName: "Kopi Nusantara",
    branchLabel: "2FA Skipped in Trial Mode · Soft-Nudge Active",
    notes:
      "PRD 12 §2.2: Trial Soft-Nudge allows skipping 2FA for now, but 6 sensitive actions remain hard-gated by 403 MFA_SETUP_REQUIRED.",
  });
}

