import type { MfaMethod, MfaVerifyInput } from "@/lib/auth/types";

interface ResolveMfaVerifyArgs {
  identifier: string;
  method: MfaMethod;
  useBackupCode: boolean;
  otpCode: string;
  recoveryCode: string;
  trustBrowser30d: boolean;
}

export type MfaVerifyResolution =
  | { ok: true; payload: MfaVerifyInput }
  | { ok: false; error: string };

export type MfaTokenValidation =
  | { ok: true; code: string }
  | { ok: false; error: string };

/** Shared validation for 6-digit TOTP codes and single-use backup recovery codes. */
export function validateMfaToken({
  rawCode,
  isBackupCode,
  backupExample,
}: {
  rawCode: string;
  isBackupCode: boolean;
  backupExample?: string;
}): MfaTokenValidation {
  if (isBackupCode) {
    const clean = rawCode.trim().toUpperCase();
    if (clean.length < 8) {
      return {
        ok: false,
        error: backupExample
          ? `Enter a valid single-use backup code (e.g. ${backupExample}).`
          : "Enter a valid single-use backup recovery code.",
      };
    }
    return { ok: true, code: clean };
  }

  const cleanOtp = rawCode.trim();
  if (cleanOtp.length !== 6) {
    return {
      ok: false,
      error: "Enter all 6 digits from your authenticator app.",
    };
  }
  return { ok: true, code: cleanOtp };
}

/** Validates MFA challenge inputs and builds the verification payload. */
export function resolveMfaVerifyPayload({
  identifier,
  method,
  useBackupCode,
  otpCode,
  recoveryCode,
  trustBrowser30d,
}: ResolveMfaVerifyArgs): MfaVerifyResolution {
  if (method === "passkey") {
    return {
      ok: true,
      payload: {
        identifier,
        method: "passkey",
        codeOrRecovery: "webauthn_assertion_ok",
        isBackupCode: false,
        trustBrowser30d,
      },
    };
  }

  const token = validateMfaToken({
    rawCode: useBackupCode ? recoveryCode : otpCode,
    isBackupCode: useBackupCode,
    backupExample: "JPR-8492-A1",
  });

  if (!token.ok) {
    return token;
  }

  return {
    ok: true,
    payload: {
      identifier,
      method: "totp",
      codeOrRecovery: token.code,
      isBackupCode: useBackupCode,
      trustBrowser30d,
    },
  };
}
