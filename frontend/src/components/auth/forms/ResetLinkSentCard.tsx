"use client";

import { CheckCircle2 } from "lucide-react";

interface ResetLinkSentCardProps {
  sentTo: string;
  onBackToSignIn: () => void;
}

export function ResetLinkSentCard({ sentTo, onBackToSignIn }: ResetLinkSentCardProps) {
  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="inline-flex size-10 items-center justify-center rounded-full bg-tint-mint text-[var(--tint-ink-mint)]">
        <CheckCircle2 className="size-5" aria-hidden />
      </div>
      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink">
          Reset link sent
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          If <span className="font-mono text-ink">{sentTo}</span> matches an active workspace
          account, a password reset link (valid for{" "}
          <span className="font-medium text-ink">30 minutes</span>) has been dispatched. Updating
          your password automatically revokes all other active sessions.
        </p>
      </div>
      <button
        type="button"
        onClick={onBackToSignIn}
        className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-line-strong bg-surface text-[13px] font-medium text-ink transition-colors hover:bg-surface-2"
      >
        Return to sign in
      </button>
    </div>
  );
}

