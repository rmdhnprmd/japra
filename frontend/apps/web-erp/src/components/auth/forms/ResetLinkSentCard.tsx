"use client";

import { CheckCircle2 } from "lucide-react";
import { AuthButton } from "../primitives/AuthButton";
import { AuthCard } from "../primitives/AuthCard";
import { AuthFormHeader } from "../primitives/AuthFormHeader";

interface ResetLinkSentCardProps {
  sentTo: string;
  onBackToSignIn: () => void;
}

export function ResetLinkSentCard({ sentTo, onBackToSignIn }: ResetLinkSentCardProps) {
  return (
    <AuthCard className="space-y-4">
      <div className="inline-flex size-10 items-center justify-center rounded-full bg-tint-mint text-[var(--tint-ink-mint)]">
        <CheckCircle2 className="size-5" aria-hidden />
      </div>
      <AuthFormHeader
        size="sm"
        title="Reset link sent"
        descriptionClassName="mt-1.5"
        description={
          <>
            If <span className="font-mono text-ink">{sentTo}</span> matches an active workspace
            account, a password reset link (valid for{" "}
            <span className="font-medium text-ink">30 minutes</span>) has been dispatched. Updating
            your password automatically revokes all other active sessions.
          </>
        }
      />
      <AuthButton variant="secondary" fullWidth onClick={onBackToSignIn}>
        Return to sign in
      </AuthButton>
    </AuthCard>
  );
}
