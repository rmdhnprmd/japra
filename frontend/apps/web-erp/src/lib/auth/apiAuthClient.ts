import { apiRequest } from "../apiClient";
import {
  activateTwoFactorSetup as mockActivateMfa,
  requestPasswordReset as mockPasswordReset,
  signInWithEmail as mockSignInEmail,
  signInWithSso as mockSignInSso,
  signInWithStaffId as mockSignInStaff,
  verifyTwoFactorChallenge as mockVerifyMfa,
} from "./mockAuthClient";
import type {
  AuthErrorCode,
  AuthErrorPayload,
  AuthOutcome,
  EmailSignInInput,
  MfaVerifyInput,
  PostLoginRoutingResult,
  SsoProvider,
  StaffSignInInput,
} from "./types";

const USE_MOCK_AUTH = process.env.NEXT_PUBLIC_AUTH_MODE === "mock";

function mapRouting(raw: Record<string, unknown>): PostLoginRoutingResult {
  return {
    destinationPath: String(raw.destination_path ?? "/dashboard"),
    destinationLabel: String(raw.destination_label ?? "app.japra.com/dashboard"),
    roleLabel: String(raw.role_label ?? "Workspace User"),
    identifier: String(raw.identifier ?? ""),
    tenantName: String(raw.tenant_name ?? "Workspace"),
    branchLabel: String(raw.branch_label ?? "HQ"),
    sessionCookieName: "japra_erp_session",
    handoffCode: typeof raw.handoff_code === "string" ? raw.handoff_code : undefined,
    readOnlyMode: Boolean(raw.read_only_mode),
    notes: String(raw.notes ?? "Session established."),
  };
}

function mapError(status: number, raw: Record<string, unknown>): AuthErrorPayload {
  const rawCode = String(raw.rule_code ?? raw.code ?? "INVALID_CREDENTIALS");
  const knownCodes: ReadonlySet<string> = new Set([
    "SSO_USER_NOT_PROVISIONED",
    "RATE_LIMIT_EXCEEDED",
    "SUBSCRIPTION_HARD_SUSPENDED",
    "MFA_SETUP_REQUIRED",
    "INVALID_CREDENTIALS",
    "INVALID_MFA_CODE",
  ]);
  const code = (knownCodes.has(rawCode) ? rawCode : "INVALID_CREDENTIALS") as AuthErrorCode;
  const httpStatus = (
    status === 400 || status === 401 || status === 403 || status === 429 ? status : 401
  ) as AuthErrorPayload["httpStatus"];

  const auditMeta = (raw.audit_metadata ?? {}) as Record<string, unknown>;
  const pinCoolingRaw = auditMeta.pin_cooling as Record<string, unknown> | undefined;

  return {
    httpStatus,
    code,
    title:
      code === "MFA_SETUP_REQUIRED"
        ? "Two-Factor Authentication Required"
        : code === "SUBSCRIPTION_HARD_SUSPENDED"
          ? "Workspace Temporarily Unavailable"
          : code === "RATE_LIMIT_EXCEEDED"
            ? "Too Many Sign-In Attempts"
            : "Authentication Failed",
    message: String(raw.user_message ?? raw.message ?? "Unable to sign in with the provided credentials."),
    allowsMfaSetup: code === "MFA_SETUP_REQUIRED",
    metaLabel: code === "RATE_LIMIT_EXCEEDED" ? "Rate Limit Scope" : undefined,
    metaValue:
      typeof (raw.meta as Record<string, unknown> | undefined)?.scope === "string"
        ? String((raw.meta as Record<string, unknown>).scope)
        : undefined,
    pinCooling: pinCoolingRaw
      ? {
          code: "PIN_RESET_COOLING_PERIOD_ACTIVE",
          remainingLabel: `${Math.ceil(Number(pinCoolingRaw.remaining_seconds ?? 0) / 3600)}h remaining`,
          description: "24-Hour High-Risk Cooling Period is active after a recent Tenant Admin PIN reset.",
        }
      : undefined,
  };
}

function mapOutcome(status: number, raw: Record<string, unknown>): AuthOutcome {
  if (status >= 400 || raw.status === "error") {
    return { status: "error", error: mapError(status, raw) };
  }

  if (raw.status === "mfa_required" && raw.challenge && typeof raw.challenge === "object") {
    const c = raw.challenge as Record<string, unknown>;
    return {
      status: "mfa_required",
      challenge: {
        identifier: String(c.identifier ?? ""),
        roleLabel: String(c.role_label ?? "Workspace User"),
        tenantSlug: String(c.tenant_slug ?? ""),
        tenantName: String(c.tenant_name ?? ""),
        passkeyAvailable: Boolean(c.passkey_available),
      },
    };
  }

  if (raw.status === "mfa_setup_required" && raw.setup && typeof raw.setup === "object") {
    const s = raw.setup as Record<string, unknown>;
    return {
      status: "mfa_setup_required",
      setup: {
        identifier: String(s.identifier ?? ""),
        tenantSlug: String(s.tenant_slug ?? ""),
        mode: s.mode === "mandatory" ? "mandatory" : "trial_soft_nudge",
        totpSecret: String(s.totp_secret ?? ""),
        issuerAccount: String(s.issuer_account ?? ""),
        recoveryCodes: Array.isArray(s.recovery_codes) ? s.recovery_codes.map(String) : [],
      },
    };
  }

  if (raw.status === "authenticated" && raw.routing && typeof raw.routing === "object") {
    return {
      status: "authenticated",
      routing: mapRouting(raw.routing as Record<string, unknown>),
    };
  }

  return { status: "error", error: mapError(status, raw) };
}

export async function signInWithEmail(input: EmailSignInInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockSignInEmail(input);
  }

  try {
    const res = await apiRequest<Record<string, unknown>>("/api/auth/login/email", {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        password: input.password,
        remember_device: input.rememberDevice,
      }),
    });

    return mapOutcome(res.status, res.data);
  } catch {
    return {
      status: "error",
      error: {
        httpStatus: 400,
        code: "INVALID_CREDENTIALS",
        title: "API Connection Unavailable",
        message: "Could not reach the JapraERP API server. Verify the backend is running.",
      },
    };
  }
}

export async function signInWithStaffId(input: StaffSignInInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockSignInStaff(input);
  }

  try {
    const res = await apiRequest<Record<string, unknown>>("/api/auth/login/staff", {
      method: "POST",
      body: JSON.stringify({
        tenant_slug: input.tenantSlug,
        staff_id: input.staffId,
        credential_mode: input.credentialMode,
        credential: input.credential,
      }),
    });

    return mapOutcome(res.status, res.data);
  } catch {
    return {
      status: "error",
      error: {
        httpStatus: 400,
        code: "INVALID_CREDENTIALS",
        title: "API Connection Unavailable",
        message: "Could not reach the JapraERP API server. Verify the backend is running.",
      },
    };
  }
}

export async function signInWithSso(provider: SsoProvider): Promise<AuthOutcome> {
  // Enterprise SAML/OIDC HRD integration lands in a subsequent sprint; preserve preview contract for now.
  return mockSignInSso(provider);
}

export async function verifyTwoFactorChallenge(input: MfaVerifyInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockVerifyMfa(input);
  }

  try {
    const res = await apiRequest<Record<string, unknown>>("/api/auth/mfa/verify", {
      method: "POST",
      body: JSON.stringify({
        code: input.codeOrRecovery,
        is_backup_code: input.isBackupCode,
        trust_browser_30d: input.trustBrowser30d,
      }),
    });

    return mapOutcome(res.status, res.data);
  } catch {
    return {
      status: "error",
      error: {
        httpStatus: 401,
        code: "INVALID_MFA_CODE",
        title: "Verification Failed",
        message: "Could not reach the JapraERP API to verify your 2FA code.",
      },
    };
  }
}

export async function activateTwoFactorSetup(identifier: string, code: string): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockActivateMfa(identifier, code);
  }

  try {
    const res = await apiRequest<Record<string, unknown>>("/api/auth/mfa/activate", {
      method: "POST",
      body: JSON.stringify({ code }),
    });

    return mapOutcome(res.status, res.data);
  } catch {
    return {
      status: "error",
      error: {
        httpStatus: 401,
        code: "INVALID_MFA_CODE",
        title: "2FA Activation Failed",
        message: "Could not reach the JapraERP API to activate 2FA.",
      },
    };
  }
}

export async function skipTrialTwoFactorSetup(): Promise<AuthOutcome> {
  const res = await apiRequest<Record<string, unknown>>("/api/auth/mfa/skip-trial", {
    method: "POST",
  });

  return mapOutcome(res.status, res.data);
}

export async function requestPasswordReset(email: string): Promise<{ sentTo: string }> {
  if (USE_MOCK_AUTH) {
    return mockPasswordReset(email);
  }

  const res = await apiRequest<Record<string, unknown>>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });

  return { sentTo: String(res.data.sent_to ?? email.trim()) };
}

export async function exchangeHandoffTicket(
  handoffCode: string,
  purpose: "onboarding_handoff" | "pos_handoff" = "onboarding_handoff",
): Promise<AuthOutcome> {
  const res = await apiRequest<Record<string, unknown>>("/api/auth/exchange-handoff", {
    method: "POST",
    body: JSON.stringify({ handoff_code: handoffCode, purpose }),
  });

  return mapOutcome(res.status, res.data);
}

export { signUpTrialTenant } from "./signupClient";

export interface PlatformLoginChallenge {
  email: string;
  fullName: string;
  platformRole: string;
  sessionCookieName: string;
  idleTimeoutMinutes: number;
}

export async function signInPlatformAdmin(
  email: string,
  password: string,
): Promise<
  | { ok: true; challenge: PlatformLoginChallenge }
  | { ok: false; code: string; message: string }
> {
  const res = await apiRequest<Record<string, unknown>>("/api/platform/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok || res.data.status !== "platform_mfa_required") {
    return {
      ok: false,
      code: String(res.data.code ?? res.data.error ?? "INVALID_CREDENTIALS"),
      message: String(res.data.message ?? "Platform authentication failed."),
    };
  }

  const c = (res.data.challenge ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    challenge: {
      email: String(c.email ?? email),
      fullName: String(c.full_name ?? "Platform Operator"),
      platformRole: String(c.platform_role ?? "SUPER_ADMIN"),
      sessionCookieName: String(c.session_cookie_name ?? "japra_admin_session"),
      idleTimeoutMinutes: Number(c.idle_timeout_minutes ?? 15),
    },
  };
}

export async function verifyPlatformMfa(
  code: string,
  isBackupCode = false,
): Promise<
  | { ok: true; destinationPath: string; email: string; platformRole: string }
  | { ok: false; code: string; message: string }
> {
  const res = await apiRequest<Record<string, unknown>>("/api/platform/auth/mfa/verify", {
    method: "POST",
    body: JSON.stringify({ code, is_backup_code: isBackupCode }),
  });

  if (!res.ok || res.data.status !== "authenticated") {
    return {
      ok: false,
      code: String(res.data.code ?? res.data.error ?? "INVALID_MFA_CODE"),
      message: String(res.data.message ?? "Platform 2FA verification failed."),
    };
  }

  const user = (res.data.platform_user ?? {}) as Record<string, unknown>;
  const routing = (res.data.routing ?? {}) as Record<string, unknown>;

  return {
    ok: true,
    destinationPath: String(routing.destination_path ?? "/platform"),
    email: String(user.email ?? ""),
    platformRole: String(user.platform_role ?? "SUPER_ADMIN"),
  };
}

