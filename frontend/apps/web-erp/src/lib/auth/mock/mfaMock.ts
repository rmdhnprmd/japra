import type { AuthOutcome, MfaVerifyInput } from "../types";
import { createRoutingResult, pause } from "./presets";

export async function verifyTwoFactorChallenge(input: MfaVerifyInput): Promise<AuthOutcome> {
  await pause();

  if (input.method === "totp" && !input.isBackupCode && input.codeOrRecovery === "000000") {
    return {
      status: "error",
      error: {
        httpStatus: 401,
        code: "INVALID_MFA_CODE",
        title: "Invalid verification code",
        message:
          "The 6-digit authenticator code has expired or does not match. Check your device clock and try again.",
      },
    };
  }

  return {
    status: "authenticated",
    routing: createRoutingResult({
      destinationPath: "/dashboard",
      destinationLabel: "app.japra.com/dashboard",
      roleLabel: "Tenant Admin",
      identifier: input.identifier,
      tenantName: "Kopi Nusantara",
      branchLabel: "8 Active Branches · Executive Overview",
      notes: input.trustBrowser30d
        ? "Host-Only session issued with 30-day trusted browser token (2FA verified)."
        : "Host-Only session issued (2FA verified for current session).",
    }),
  };
}

export async function activateTwoFactorSetup(
  identifier: string,
  code: string,
): Promise<AuthOutcome> {
  await pause();

  if (code === "000000") {
    return {
      status: "error",
      error: {
        httpStatus: 401,
        code: "INVALID_MFA_CODE",
        title: "Verification code mismatch",
        message: "Enter the current 6-digit code shown in your authenticator app to confirm enrollment.",
      },
    };
  }

  return {
    status: "authenticated",
    routing: createRoutingResult({
      destinationPath: "/dashboard",
      destinationLabel: "app.japra.com/dashboard",
      roleLabel: "Tenant Admin",
      identifier,
      tenantName: "Kopi Nusantara",
      branchLabel: "2FA Active · 10 Recovery Codes Stored",
      notes: "TOTP enrolled and 10 single-use backup recovery codes issued.",
    }),
  };
}

