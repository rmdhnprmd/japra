/**
 * Authentication contracts for JapraERP Tenant Portal (/login).
 * Aligned with PRD 12 (12-spesifikasi-login-tenant-dan-super-admin.md)
 * and Tech Stack §2 (RuleCode / SecurityErrorCode).
 */

export type AuthTab = "email" | "staff";

export type AuthStep =
  | "sign-in"
  | "forgot-password"
  | "mfa-challenge"
  | "mfa-setup"
  | "authenticated";

export type SsoProvider = "google" | "entra" | "okta";

export type StaffCredentialMode = "password" | "pos_pin";

export type MfaMethod = "totp" | "passkey";

export type AuthErrorCode =
  | "SSO_USER_NOT_PROVISIONED"
  | "RATE_LIMIT_EXCEEDED"
  | "SUBSCRIPTION_HARD_SUSPENDED"
  | "MFA_SETUP_REQUIRED"
  | "INVALID_CREDENTIALS"
  | "INVALID_MFA_CODE"
  | "TURNSTILE_VERIFICATION_FAILED"
  | "SESSION_IDLE_TIMEOUT";

export interface PinCoolingNotice {
  code: "PIN_RESET_COOLING_PERIOD_ACTIVE";
  remainingLabel: string;
  description: string;
}

export interface AuthErrorPayload {
  httpStatus: 400 | 401 | 403 | 422 | 429;
  code: AuthErrorCode;
  title: string;
  message: string;
  /** Optional contextual footer strip shown beneath Rate-Limit or Hard-Suspended banners. */
  metaLabel?: string;
  metaValue?: string;
  /** Optional 24h PIN cooling guard notice (AUTH-03 error state). */
  pinCooling?: PinCoolingNotice;
  /** Whether to show the primary "Set Up 2FA Now" CTA on MFA_SETUP_REQUIRED. */
  allowsMfaSetup?: boolean;
}

export interface MfaChallengeContext {
  identifier: string;
  roleLabel: string;
  tenantSlug: string;
  tenantName: string;
  passkeyAvailable: boolean;
}

export interface TwoFactorSetupContext {
  identifier: string;
  tenantSlug: string;
  mode: "trial_soft_nudge" | "mandatory";
  totpSecret: string;
  otpAuthUri: string;
  issuerAccount: string;
  recoveryCodes: readonly string[];
}

export interface PostLoginRoutingResult {
  destinationPath: string;
  destinationLabel: string;
  roleLabel: string;
  identifier: string;
  tenantName: string;
  branchLabel: string;
  sessionCookieName: "japra_erp_session";
  handoffCode?: string;
  readOnlyMode?: boolean;
  notes: string;
}

export type AuthOutcome =
  | { status: "mfa_required"; challenge: MfaChallengeContext }
  | { status: "mfa_setup_required"; setup: TwoFactorSetupContext }
  | { status: "authenticated"; routing: PostLoginRoutingResult }
  | { status: "error"; error: AuthErrorPayload };

export interface EmailSignInInput {
  email: string;
  password: string;
  rememberDevice: boolean;
  turnstileToken?: string | null;
}

export interface StaffSignInInput {
  tenantSlug: string;
  staffId: string;
  credentialMode: StaffCredentialMode;
  credential: string;
  turnstileToken?: string | null;
}

export interface MfaVerifyInput {
  identifier: string;
  method: MfaMethod;
  codeOrRecovery: string;
  isBackupCode: boolean;
  trustBrowser30d: boolean;
}

export type AuthPreviewPresetId =
  | "auth-01"
  | "auth-01-sso-error"
  | "auth-02"
  | "auth-02-rate-limit"
  | "auth-02-hard-suspended"
  | "auth-03-challenge"
  | "auth-03-setup-nudge"
  | "auth-03-mfa-cooling";

export type {
  PlanIntent,
  SignupErrorCode,
  SignupErrorPayload,
  TenantSignupInput,
  TenantSignupOutcome,
  TenantSignupSuccess,
} from "./signupTypes";

