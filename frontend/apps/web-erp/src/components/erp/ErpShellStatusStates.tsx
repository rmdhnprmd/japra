"use client";

import { AlertTriangle, LogIn, RefreshCw } from "lucide-react";
import type { StructuredBlockPayload } from "@japra/api-contract";
import { Spinner } from "@/components/shared/Spinner";
import { ErpButton, ErpLinkButton } from "./shared/ErpFormPrimitives";
import { StructuredBlockBanner } from "./StructuredBlockBanner";

function ErpShellRecoveryActions({
  loginLabel,
  refreshLabel,
  onRefresh,
  className,
}: {
  loginLabel: string;
  refreshLabel: string;
  onRefresh: () => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <ErpLinkButton href="/login" variant="cta" size="md" className="min-h-10 px-4">
        <LogIn className="size-3.5" aria-hidden />
        <span>{loginLabel}</span>
      </ErpLinkButton>
      <ErpButton
        type="button"
        onClick={onRefresh}
        variant="secondary"
        size="md"
        className="min-h-10 px-4 font-medium"
      >
        <RefreshCw className="size-3.5" aria-hidden />
        <span>{refreshLabel}</span>
      </ErpButton>
    </div>
  );
}

export function ErpShellLoadingState() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-bg text-ink">
      <div className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-surface px-8 py-6 shadow-[var(--shadow-card)]">
        <Spinner className="size-6 text-accent" />
        <p className="text-sm font-medium text-ink">Loading workspace...</p>
        <p className="font-mono text-[11px] text-muted">Verifying tenant RLS &amp; RBAC context</p>
      </div>
    </div>
  );
}

export function ErpShellConflictState({
  conflict,
  onRefresh,
}: {
  conflict: StructuredBlockPayload;
  onRefresh: () => void;
}) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-bg p-6 text-ink">
      <div className="w-full max-w-lg space-y-4 rounded-[20px] border border-line bg-surface p-6 shadow-[var(--shadow-card)]">
        <StructuredBlockBanner payload={conflict} />
        <ErpShellRecoveryActions
          loginLabel="Sign In Again"
          refreshLabel="Retry"
          onRefresh={onRefresh}
          className="flex flex-wrap gap-2.5"
        />
      </div>
    </div>
  );
}

export function ErpShellUnavailableState({
  errorMessage,
  onRefresh,
}: {
  errorMessage: string | null;
  onRefresh: () => void;
}) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-bg p-6 text-ink">
      <div className="w-full max-w-md space-y-4 rounded-[20px] border border-line bg-surface p-6 text-center shadow-[var(--shadow-card)]">
        <AlertTriangle className="mx-auto size-7 text-warning" aria-hidden />
        <h1 className="font-display text-lg font-medium text-ink">Workspace Session Unavailable</h1>
        <p className="text-xs text-muted">
          {errorMessage ?? "Sign in with your JapraERP account to open the workspace."}
        </p>
        <ErpShellRecoveryActions
          loginLabel="Sign In"
          refreshLabel="Reload"
          onRefresh={onRefresh}
          className="flex justify-center gap-2.5 pt-2"
        />
      </div>
    </div>
  );
}
