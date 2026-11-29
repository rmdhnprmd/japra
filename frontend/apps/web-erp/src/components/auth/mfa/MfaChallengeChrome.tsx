"use client";

import { KeyRound, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { AuthButton } from "../primitives/AuthButton";

/** Displays the active MFA user identifier and role badge above the verification header. */
export function MfaChallengeIdentityPill({
  identifier,
  roleLabel,
}: {
  identifier: string;
  roleLabel: string;
}) {
  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pr-2.5 pl-3">
      <ShieldCheck className="size-3.5 shrink-0 text-accent" aria-hidden />
      <span className="truncate font-mono text-[11px] font-medium text-ink">{identifier}</span>
      <StatusBadge tone="lavender" mono={false} className="px-2 text-[10.5px]">
        {roleLabel}
      </StatusBadge>
    </div>
  );
}

interface MfaChallengeFooterProps {
  useBackupCode: boolean;
  onToggleBackupCode: () => void;
  onToggleLostDevice: () => void;
}

/** Secondary recovery-code and lost-device actions under the MFA verification form. */
export function MfaChallengeFooter({
  useBackupCode,
  onToggleBackupCode,
  onToggleLostDevice,
}: MfaChallengeFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5 text-[12.5px]">
      <AuthButton
        variant="ghost"
        size="xs"
        onClick={onToggleBackupCode}
        className="gap-1.5 text-[12.5px] text-ink hover:bg-transparent hover:text-accent"
      >
        <KeyRound className="size-3.5 text-accent" aria-hidden />
        <span>{useBackupCode ? "Use 6-digit authenticator" : "Use backup recovery code"}</span>
      </AuthButton>

      <AuthButton
        variant="ghost"
        size="xs"
        onClick={onToggleLostDevice}
        className="text-[12.5px] hover:bg-transparent"
      >
        Lost 2FA device?
      </AuthButton>
    </div>
  );
}
