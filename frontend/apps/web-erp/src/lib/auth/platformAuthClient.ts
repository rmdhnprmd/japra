import { apiRequest } from "../apiClient";

export interface PlatformLoginChallenge {
  email: string;
  fullName: string;
  platformRole: string;
  sessionCookieName: string;
  idleTimeoutMinutes: number;
}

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
    return mapPlatformFailure(res.data, "INVALID_CREDENTIALS", "Platform authentication failed.");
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
    return mapPlatformFailure(res.data, "INVALID_MFA_CODE", "Platform 2FA verification failed.");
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
