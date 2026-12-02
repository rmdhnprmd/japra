"use client";

import type { StructuredBlockPayload } from "@japra/api-contract";
import { LogIn, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Spinner } from "@/components/shared/Spinner";
import { ErpButton, ErpLinkButton } from "./shared/forms/ErpFormPrimitives";
import { ErpAlertScene } from "./shared/ui/ErpAlertScene";
import { ErpStatusBox } from "./shared/ui/ErpStatusBox";
import { StructuredBlockBanner } from "./StructuredBlockBanner";

function ErpShellStateCard({
  outerClassName,
  cardClassName,
  children,
}: {
  outerClassName?: string;
  cardClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex min-h-svh items-center justify-center bg-bg text-ink ${outerClassName ?? ""}`}>
      <ErpStatusBox message={children} className={`text-ink ${cardClassName ?? ""}`} />
    </div>
  );
}

function ErpShellRecoveryActions({
  loginLabel,
  refreshLabel,
  onRefresh,
}: {
  loginLabel: string;
  refreshLabel: string;
  onRefresh: () => void;
}) {
  return (
    <>
      <ErpLinkButton href="/login" variant="cta" size="md" rounded="xl" className="min-h-10 px-4">
        <LogIn className="size-3.5" aria-hidden />
        <span>{loginLabel}</span>
      </ErpLinkButton>
      <ErpButton
        type="button"
        onClick={onRefresh}
        variant="secondary"
        size="md"
        rounded="xl"
        className="min-h-10 px-4 font-medium"
      >
        <RefreshCw className="size-3.5" aria-hidden />
        <span>{refreshLabel}</span>
      </ErpButton>
    </>
  );
}

export function ErpShellLoadingState() {
  return (
    <ErpShellStateCard cardClassName="flex flex-col items-center gap-3 px-8 py-6 text-left">
      <Spinner className="size-6 text-accent" />
      <p className="text-sm font-medium text-ink">Loading workspace...</p>
      <p className="font-mono text-[11px] text-muted">Verifying tenant RLS &amp; RBAC context</p>
    </ErpShellStateCard>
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
    <ErpAlertScene
      variant="conflict"
      fullViewport
      actions={
        <ErpShellRecoveryActions
          loginLabel="Sign In Again"
          refreshLabel="Retry"
          onRefresh={onRefresh}
        />
      }
    >
      <StructuredBlockBanner payload={conflict} />
    </ErpAlertScene>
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
    <ErpAlertScene
      variant="session-unavailable"
      description={
        errorMessage ?? "Sign in with your JapraERP account to open the workspace."
      }
      fullViewport
      actions={
        <ErpShellRecoveryActions
          loginLabel="Sign In"
          refreshLabel="Reload"
          onRefresh={onRefresh}
        />
      }
    />
  );
}
