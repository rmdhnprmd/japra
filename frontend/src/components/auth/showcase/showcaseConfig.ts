import type { AuthTab } from "@/lib/auth/types";
import type { useLoginFlow } from "../hooks/useLoginFlow";
import type { ShowcaseVariant } from "./AuthShowcasePanel";

type LoginFlow = ReturnType<typeof useLoginFlow>;

const FOOTER_TEXT_BY_VARIANT: Record<ShowcaseVariant, string> = {
  "auth-01": "Host-Only Cookie · 2FA & Zero JIT SSO",
  "auth-02": "5-Attempt Limit · (Staff + Slug + IP)",
  "auth-03": "Host-Only Cookie · TOTP & FIDO2 WebAuthn",
};

export interface ShowcaseConfig {
  variant: ShowcaseVariant;
  motionKey: string;
  securityFooterText: string;
}

/** Resolves showcase variant, animation key, and footer copy for the active auth step. */
export function getShowcaseConfig(
  step: LoginFlow["step"],
  tab: AuthTab,
  error: LoginFlow["error"],
): ShowcaseConfig {
  let variant: ShowcaseVariant = "auth-01";
  if (step === "mfa-challenge" || step === "mfa-setup") {
    variant = "auth-03";
  } else if (tab === "staff") {
    variant = "auth-02";
  }

  const motionKey =
    error?.httpStatus === 403 ? `${variant}:403:${error.code}` : variant;

  return {
    variant,
    motionKey,
    securityFooterText: FOOTER_TEXT_BY_VARIANT[variant],
  };
}

