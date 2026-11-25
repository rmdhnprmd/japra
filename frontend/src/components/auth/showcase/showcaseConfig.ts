import type { AuthTab } from "@/lib/auth/types";
import type { useLoginFlow } from "../hooks/useLoginFlow";
import type { ShowcaseVariant } from "./AuthShowcasePanel";

type LoginFlow = ReturnType<typeof useLoginFlow>;

export interface ShowcaseConfig {
  variant: ShowcaseVariant;
  motionKey: string;
}

/** Resolves showcase variant and animation key for the active auth step. */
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
  };
}

