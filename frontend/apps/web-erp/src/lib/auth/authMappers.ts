import type {
  AuthErrorCode,
  AuthErrorPayload,
  AuthOutcome,
  PostLoginRoutingResult,
} from "./types";

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set([
  "SSO_USER_NOT_PROVISIONED",
  "RATE_LIMIT_EXCEEDED",
  "SUBSCRIPTION_HARD_SUSPENDED",
  "MFA_SETUP_REQUIRED",
  "INVALID_CREDENTIALS",
  "INVALID_MFA_CODE",
  "TURNSTILE_VERIFICATION_FAILED",
  "SESSION_IDLE_TIMEOUT",
]);

const ERROR_TITLES: Partial<Record<AuthErrorCode, string>> = {
  MFA_SETUP_REQUIRED: "Two-Factor Authentication Required",
  SUBSCRIPTION_HARD_SUSPENDED: "Workspace Temporarily Unavailable",
  RATE_LIMIT_EXCEEDED: "Too Many Sign-In Attempts",
  TURNSTILE_VERIFICATION_FAILED: "Human Verification Required",
  SESSION_IDLE_TIMEOUT: "Session Timed Out",
};

export interface NetworkAuthErrorOptions {
  httpStatus: AuthErrorPayload["httpStatus"];
  code: AuthErrorCode;
  title: string;
  message: string;
}

function buildFallbackOtpAuthUri(secret: string, issuerAccount: string): string {
  const cleanSecret = secret.replace(/[^A-Z2-7]/gi, "").toUpperCase();
  const label = encodeURIComponent(issuerAccount || "JapraERP");
  const issuer = encodeURIComponent("JapraERP");
  return `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function buildNetworkAuthError(options: NetworkAuthErrorOptions): AuthOutcome {
  return {
    status: "error",
    error: options,
  };
}

export function mapRouting(raw: Record<string, unknown>): PostLoginRoutingResult {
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

export function mapError(status: number, raw: Record<string, unknown>): AuthErrorPayload {
  const rawCode = String(raw.rule_code ?? raw.code ?? "INVALID_CREDENTIALS");
  const code = (KNOWN_ERROR_CODES.has(rawCode) ? rawCode : "INVALID_CREDENTIALS") as AuthErrorCode;
  const httpStatus = (
    status === 400 || status === 401 || status === 403 || status === 422 || status === 429
      ? status
      : 401
  ) as AuthErrorPayload["httpStatus"];

  const auditMeta = (raw.audit_metadata ?? {}) as Record<string, unknown>;
  const pinCoolingRaw = auditMeta.pin_cooling as Record<string, unknown> | undefined;

  return {
    httpStatus,
    code,
    title: ERROR_TITLES[code] ?? "Authentication Failed",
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

export function mapOutcome(status: number, raw: Record<string, unknown>): AuthOutcome {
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
    const totpSecret = String(s.totp_secret ?? "");
    const issuerAccount = String(s.issuer_account ?? "");
    return {
      status: "mfa_setup_required",
      setup: {
        identifier: String(s.identifier ?? ""),
        tenantSlug: String(s.tenant_slug ?? ""),
        mode: s.mode === "mandatory" ? "mandatory" : "trial_soft_nudge",
        totpSecret,
        otpAuthUri:
          typeof s.otpauth_uri === "string" && s.otpauth_uri.length > 0
            ? s.otpauth_uri
            : buildFallbackOtpAuthUri(totpSecret, issuerAccount),
        issuerAccount,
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
