"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import type { AuthTab } from "@/lib/auth/types";
import { AuthErrorBanner } from "./feedback/AuthErrorBanner";
import { AuthMethodTabs } from "./forms/AuthMethodTabs";
import { useLoginFlow } from "./hooks/useLoginFlow";
import { AuthShell } from "./layout/AuthShell";
import { AuthPreviewBar, preloadStaffIdForm } from "./lazyAuthComponents";
import { LoginStepContent } from "./LoginStepContent";
import { AuthShowcasePanel } from "./showcase/AuthShowcasePanel";
import { getShowcaseConfig } from "./showcase/showcaseConfig";
import { AuthErrorBannerSkeleton } from "./skeletons/FeedbackSkeletons";
import { AuthShowcasePanelSkeleton } from "./skeletons/ShowcaseSkeleton";

/** Isolated query-string reader so /login stays statically pre-rendered under Suspense. */
function LoginTabQuerySync({ onStaffQuery }: { onStaffQuery: () => void }) {
  const searchParams = useSearchParams();
  const isStaff = searchParams.get("tab") === "staff";

  useEffect(() => {
    if (isStaff) {
      onStaffQuery();
    }
  }, [isStaff, onStaffQuery]);

  return null;
}

export function LoginWorkspace({ initialTab = "email" }: { initialTab?: AuthTab }) {
  const flow = useLoginFlow(initialTab);
  const showcase = getShowcaseConfig(flow.step, flow.tab, flow.error);

  return (
    <>
      <Suspense fallback={null}>
        <LoginTabQuerySync onStaffQuery={flow.handleStaffQuery} />
      </Suspense>

      <AuthShell
        securityFooterText={showcase.securityFooterText}
        showBackToSignIn={flow.step !== "sign-in"}
        onBackToSignIn={flow.handleBackToSignIn}
        showcase={
          flow.showSkeleton ? (
            <AuthShowcasePanelSkeleton variant={showcase.variant} />
          ) : (
            <AuthShowcasePanel variant={showcase.variant} motionKey={showcase.motionKey} />
          )
        }
      >
        {flow.step === "sign-in" ? (
          <div className="mb-6">
            <AuthMethodTabs
              activeTab={flow.tab}
              onChangeTab={flow.handleTabChange}
              onPreloadStaff={preloadStaffIdForm}
            />
          </div>
        ) : null}

        {flow.error ? (
          flow.showSkeleton ? (
            <AuthErrorBannerSkeleton
              variant={flow.error.code === "MFA_SETUP_REQUIRED" ? "mfa-gate" : "standard"}
            />
          ) : (
            <AuthErrorBanner
              error={flow.error}
              onDismiss={flow.handleDismissError}
              onReturnToWorkspace={flow.handleBackToSignIn}
              onStartMfaSetup={flow.handleStartMfaSetupFromError}
            />
          )
        ) : null}

        <LoginStepContent flow={flow} />
      </AuthShell>

      <AuthPreviewBar
        activePreset={flow.activePreset}
        onSelectPreset={flow.handleSelectPreset}
        skeletonPinned={flow.skeletonPinned}
        onToggleSkeletonPin={flow.handleToggleSkeletonPin}
        onReplaySkeleton={flow.handleReplaySkeleton}
      />
    </>
  );
}
