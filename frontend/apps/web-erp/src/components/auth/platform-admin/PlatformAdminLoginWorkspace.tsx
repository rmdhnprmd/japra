"use client";

import { ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { AuthHeroBackdrop } from "../layout/AuthHeroBackdrop";
import { AuthCard } from "../primitives/AuthCard";
import { InlineErrorAlert } from "../primitives/DismissibleErrorAlert";
import { PlatformAdminSignInSkeleton } from "../skeletons/SignInSkeletons";
import { PlatformAdminAuthenticatedView } from "./PlatformAdminAuthenticatedView";
import { PlatformAdminCredentialForm } from "./PlatformAdminCredentialForm";
import { PlatformAdminMfaForm } from "./PlatformAdminMfaForm";
import { PlatformAdminMfaSetupForm } from "./PlatformAdminMfaSetupForm";
import { usePlatformAdminLogin } from "./usePlatformAdminLogin";

function PlatformAdminHeader() {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-tint-lavender text-[var(--tint-ink-lavender)]">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="font-display text-lg font-normal tracking-[-0.02em] text-ink">
            Japra Platform Console
          </h1>
          <p className="font-mono text-[11px] text-muted">
            admin.japra.com · Isolated Internal Access
          </p>
        </div>
      </div>
      <StatusBadge tone="lavender" className="font-medium">
        2FA MANDATORY
      </StatusBadge>
    </div>
  );
}

/**
 * Isolated Super Admin Platform Console Login (admin.japra.com/login).
 * Zero public registration, 100% mandatory 2FA, japra_admin_session (SameSite=Strict, 15m idle).
 */
export function PlatformAdminLoginWorkspace() {
  const flow = usePlatformAdminLogin();

  return (
    <AuthHeroBackdrop
      as="main"
      className="flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12"
    >
      <AuthCard variant="glass" className="w-full max-w-md space-y-5">
        <PlatformAdminHeader />

        {flow.errorMessage ? <InlineErrorAlert message={flow.errorMessage} /> : null}

        {flow.isCheckingSession || flow.isRedirecting ? (
          <PlatformAdminSignInSkeleton
            ariaLabel={
              flow.isRedirecting
                ? "Redirecting to platform console..."
                : "Verifying isolated platform session..."
            }
          />
        ) : flow.authenticatedInfo ? (
          <PlatformAdminAuthenticatedView info={flow.authenticatedInfo} />
        ) : flow.mfaSetup ? (
          <PlatformAdminMfaSetupForm
            setup={flow.mfaSetup}
            code={flow.mfaCode}
            isPending={flow.isPending}
            onCodeChange={flow.setMfaCode}
            onSubmit={flow.handleMfaSetupSubmit}
          />
        ) : flow.challenge ? (
          <PlatformAdminMfaForm
            challenge={flow.challenge}
            mfaCode={flow.mfaCode}
            isBackupCode={flow.isBackupCode}
            isPending={flow.isPending}
            onMfaCodeChange={flow.setMfaCode}
            onToggleBackupCode={flow.handleToggleBackupCode}
            onSubmit={flow.handleMfaSubmit}
          />
        ) : (
          <PlatformAdminCredentialForm
            email={flow.email}
            password={flow.password}
            isPending={flow.isPending}
            onEmailChange={flow.setEmail}
            onPasswordChange={flow.setPassword}
            onSubmit={flow.handleCredentialSubmit}
          />
        )}
      </AuthCard>
    </AuthHeroBackdrop>
  );
}
