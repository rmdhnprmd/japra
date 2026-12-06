import { apiRequest } from "../apiClient";
import { IS_MOCK_AUTH } from "./authMode";
import { buildNetworkAuthError, mapOutcome, type NetworkAuthErrorOptions } from "./authMappers";
import {
  activateTwoFactorSetup as mockActivateMfa,
  requestPasswordReset as mockPasswordReset,
  signInWithEmail as mockSignInEmail,
  signInWithSso as mockSignInSso,
  signInWithStaffId as mockSignInStaff,
  verifyTwoFactorChallenge as mockVerifyMfa,
} from "./mockAuthClient";
import type {
  AuthOutcome,
  EmailSignInInput,
  MfaVerifyInput,
  SsoProvider,
  StaffSignInInput,
} from "./types";

const USE_MOCK_AUTH = IS_MOCK_AUTH;

const API_UNREACHABLE_ERROR: NetworkAuthErrorOptions = {
  httpStatus: 400,
  code: "INVALID_CREDENTIALS",
  title: "API Connection Unavailable",
  message: "Could not reach the JapraERP API server. Verify the backend is running.",
};

async function postAuthOutcome(
  path: string,
  payload: Record<string, unknown>,
  networkError: NetworkAuthErrorOptions = API_UNREACHABLE_ERROR,
): Promise<AuthOutcome> {
  try {
    const res = await apiRequest<Record<string, unknown>>(path, {
      method: "POST",
      body: JSON.stringify(payload),
    });

    return mapOutcome(res.status, res.data);
  } catch {
    return buildNetworkAuthError(networkError);
  }
}

export async function signInWithEmail(input: EmailSignInInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockSignInEmail(input);
  }

  return postAuthOutcome("/api/auth/login/email", {
    email: input.email,
    password: input.password,
    remember_device: input.rememberDevice,
  });
}

export async function signInWithStaffId(input: StaffSignInInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockSignInStaff(input);
  }

  return postAuthOutcome("/api/auth/login/staff", {
    tenant_slug: input.tenantSlug,
    staff_id: input.staffId,
    credential_mode: input.credentialMode,
    credential: input.credential,
  });
}

export async function signInWithSso(provider: SsoProvider): Promise<AuthOutcome> {
  // Enterprise SAML/OIDC HRD integration lands in a subsequent sprint; preserve preview contract for now.
  return mockSignInSso(provider);
}

export async function verifyTwoFactorChallenge(input: MfaVerifyInput): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockVerifyMfa(input);
  }

  return postAuthOutcome(
    "/api/auth/mfa/verify",
    {
      code: input.codeOrRecovery,
      is_backup_code: input.isBackupCode,
      trust_browser_30d: input.trustBrowser30d,
    },
    {
      httpStatus: 401,
      code: "INVALID_MFA_CODE",
      title: "Verification Failed",
      message: "Could not reach the JapraERP API to verify your 2FA code.",
    },
  );
}

export async function activateTwoFactorSetup(identifier: string, code: string): Promise<AuthOutcome> {
  if (USE_MOCK_AUTH) {
    return mockActivateMfa(identifier, code);
  }

  return postAuthOutcome(
    "/api/auth/mfa/activate",
    { code },
    {
      httpStatus: 401,
      code: "INVALID_MFA_CODE",
      title: "2FA Activation Failed",
      message: "Could not reach the JapraERP API to activate 2FA.",
    },
  );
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
  return postAuthOutcome(
    "/api/auth/exchange-handoff",
    { handoff_code: handoffCode, purpose },
    { ...API_UNREACHABLE_ERROR, httpStatus: 401 },
  );
}

/** Requests a 60s single-use POS handoff ticket for the active tenant session. */
export async function issuePosHandoff(): Promise<{
  handoffCode: string | null;
  redirectUrl: string | null;
}> {
  try {
    const res = await apiRequest<Record<string, unknown>>("/api/auth/pos-handoff", {
      method: "POST",
    });
    if (!res.ok) {
      return { handoffCode: null, redirectUrl: null };
    }
    return {
      handoffCode: typeof res.data.handoff_code === "string" ? res.data.handoff_code : null,
      redirectUrl: typeof res.data.redirect_url === "string" ? res.data.redirect_url : null,
    };
  } catch {
    return { handoffCode: null, redirectUrl: null };
  }
}

export { signUpTrialTenant } from "./signupClient";
export {
  type PlatformLoginChallenge,
  signInPlatformAdmin,
  verifyPlatformMfa,
} from "./platformAuthClient";
