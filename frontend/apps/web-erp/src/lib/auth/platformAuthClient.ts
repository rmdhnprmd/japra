import type { PlatformMfaSetupDto, PlatformRoleCode } from "@japra/api-contract";
import { apiRequest } from "../apiClient";

export interface PlatformLoginChallenge {
  email: string;
  fullName: string;
  platformRole: string;
  sessionCookieName: string;
  idleTimeoutMinutes: number;
}

export interface PlatformMfaSetupChallenge {
  email: string;
  fullName: string;
  platformRole: PlatformRoleCode;
  totpSecret: string;
  otpAuthUri: string;
  issuerAccount: string;
  recoveryCodes: string[];
  sessionCookieName: string;
  idleTimeoutMinutes: number;
}

export type SignInPlatformResult =
  | { ok: true; mode: "verify"; challenge: PlatformLoginChallenge }
  | { ok: true; mode: "setup"; setup: PlatformMfaSetupChallenge }
  | { ok: false; code: string; message: string };

export type CompletePlatformMfaResult =
  | { ok: true; destinationPath: string; email: string; platformRole: string }
  | { ok: false; code: string; message: string };

function mapPlatformFailure(
  data: Record<string, unknown>,
  defaultCode: string,
  defaultMessage: string,
): { ok: false; code: string; message: string } {
  return {
    ok: false,
    code: String(data.code ?? data.error ?? defaultCode),
    message: String(data.message ?? defaultMessage),
  };
}

function mapAuthenticatedResponse(
  data: Record<string, unknown>,
  defaultCode: string,
  defaultMessage: string,
): CompletePlatformMfaResult {
  const user = (data.platform_user ?? {}) as Record<string, unknown>;
  const routing = (data.routing ?? {}) as Record<string, unknown>;

  if (data.status !== "authenticated") {
    return mapPlatformFailure(data, defaultCode, defaultMessage);
  }

  return {
    ok: true,
    destinationPath: String(routing.destination_path ?? "/platform"),
    email: String(user.email ?? ""),
    platformRole: String(user.platform_role ?? "SUPER_ADMIN"),
  };
}

export async function signInPlatformAdmin(
  email: string,
  password: string,
  turnstileToken?: string | null,
): Promise<SignInPlatformResult> {
  const headers: Record<string, string> = {};
  if (turnstileToken) {
    headers["CF-Turnstile-Response"] = turnstileToken;
  }

  const res = await apiRequest<Record<string, unknown>>("/api/platform/auth/login", {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    return mapPlatformFailure(res.data, "INVALID_CREDENTIALS", "Platform authentication failed.");
  }

  if (res.data.status === "platform_mfa_setup_required") {
    const s = (res.data.setup ?? {}) as Partial<PlatformMfaSetupDto>;
    return {
      ok: true,
      mode: "setup",
      setup: {
        email: String(s.email ?? email),
        fullName: String(s.full_name ?? "Platform Operator"),
        platformRole: (s.platform_role ?? "SUPER_ADMIN") as PlatformRoleCode,
        totpSecret: String(s.totp_secret ?? ""),
        otpAuthUri: String(s.otpauth_uri ?? ""),
        issuerAccount: String(s.issuer_account ?? `JapraERP Platform:${email}`),
        recoveryCodes: Array.isArray(s.recovery_codes) ? s.recovery_codes.map(String) : [],
        sessionCookieName: String(s.session_cookie_name ?? "japra_admin_session"),
        idleTimeoutMinutes: Number(s.idle_timeout_minutes ?? 15),
      },
    };
  }

  if (res.data.status === "platform_mfa_required") {
    const c = (res.data.challenge ?? {}) as Record<string, unknown>;
    return {
      ok: true,
      mode: "verify",
      challenge: {
        email: String(c.email ?? email),
        fullName: String(c.full_name ?? "Platform Operator"),
        platformRole: String(c.platform_role ?? "SUPER_ADMIN"),
        sessionCookieName: String(c.session_cookie_name ?? "japra_admin_session"),
        idleTimeoutMinutes: Number(c.idle_timeout_minutes ?? 15),
      },
    };
  }

  return mapPlatformFailure(res.data, "INVALID_CREDENTIALS", "Platform authentication failed.");
}

export async function verifyPlatformMfa(
  code: string,
  isBackupCode = false,
): Promise<CompletePlatformMfaResult> {
  const res = await apiRequest<Record<string, unknown>>("/api/platform/auth/mfa/verify", {
    method: "POST",
    body: JSON.stringify({ code, is_backup_code: isBackupCode }),
  });

  if (!res.ok) {
    return mapPlatformFailure(res.data, "INVALID_MFA_CODE", "Platform 2FA verification failed.");
  }

  return mapAuthenticatedResponse(res.data, "INVALID_MFA_CODE", "Platform 2FA verification failed.");
}

export async function activatePlatformMfa(code: string): Promise<CompletePlatformMfaResult> {
  const res = await apiRequest<Record<string, unknown>>("/api/platform/auth/mfa/activate", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

  if (!res.ok) {
    return mapPlatformFailure(res.data, "INVALID_MFA_CODE", "Platform 2FA activation failed.");
  }

  return mapAuthenticatedResponse(res.data, "INVALID_MFA_CODE", "Platform 2FA activation failed.");
}
