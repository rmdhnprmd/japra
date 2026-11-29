"use client";

import { Shield } from "lucide-react";
import { AuthInfoCallout } from "../primitives/AuthInfoCallout";

/** Status banner indicating whether 2FA enrollment is soft-nudge or hard-enforced. */
export function SetupModeBanner({ isTrialNudge }: { isTrialNudge: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/25 bg-tint-lavender px-3 py-2 text-[var(--tint-ink-lavender)]">
      <div className="flex items-center gap-2 text-[11.5px] font-semibold">
        <Shield className="size-3.5 shrink-0" aria-hidden />
        <span>
          {isTrialNudge
            ? "14-Day Trial Soft-Nudge · Recommended Security"
            : "Mandatory 2FA Activation Required"}
        </span>
      </div>
      <span className="font-mono text-[10px] font-semibold tracking-wide">
        {isTrialNudge ? "SOFT-NUDGE" : "HARD-ENFORCED"}
      </span>
    </div>
  );
}

/** Guidance box shown when enrolling a FIDO2/platform Passkey instead of TOTP. */
export function PasskeyEnrollmentBox() {
  return (
    <AuthInfoCallout
      surface="subtle"
      title="Enroll Hardware Security Key or Platform Passkey"
      description="Register Touch ID, Windows Hello, or a YubiKey. Store the 10 backup recovery codes below before completing enrollment."
    />
  );
}
