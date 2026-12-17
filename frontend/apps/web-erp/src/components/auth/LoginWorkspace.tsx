"use client";

import type { AuthTab } from "@/lib/auth/types";
import { AuthErrorBanner } from "./feedback/AuthErrorBanner";
import { AuthMethodTabs } from "./forms/AuthMethodTabs";
import { useLoginFlow } from "./hooks/useLoginFlow";
import { AuthShell } from "./layout/AuthShell";
import { SearchParamSync } from "./layout/SearchParamSync";
import { AuthPreviewBar, preloadStaffIdForm } from "./lazyAuthComponents";
import { LoginStepContent } from "./LoginStepContent";
import { AuthShowcasePanel } from "./showcase/AuthShowcasePanel";
import { getShowcaseConfig } from "./showcase/showcaseConfig";
import { AuthErrorBannerSkeleton } from "./skeletons/FeedbackSkeletons";
import { AuthShowcasePanelSkeleton } from "./skeletons/ShowcaseSkeleton";
import { AuthMethodTabsSkeleton } from "./skeletons/SignInSkeletons";

export function LoginWorkspace({ initialTab = "email" }: { initialTab?: AuthTab }) {
  const flow = useLoginFlow(initialTab);
  const showcase = getShowcaseConfig(flow.step, flow.tab, flow.error);
  const showSessionProbeSkeleton = flow.isCheckingSession;

  return (
    <>
      <SearchParamSync
        paramName="tab"
        onResolve={(value) => {
          if (value === "staff") {
            flow.handleStaffQuery();
          }
        }}
      />

      <SearchParamSync
        paramName="reason"
        onResolve={(value) => {
          if (value === "idle_timeout") {
            flow.handleIdleTimeoutNotice();
          }
        }}
      />

      <AuthShell
        showBackToSignIn={!showSessionProbeSkeleton && !flow.isRedirecting && flow.step !== "sign-in"}
        onBackToSignIn={flow.handleBackToSignIn}
        showcase={
          showSessionProbeSkeleton || flow.showSkeleton ? (
            <AuthShowcasePanelSkeleton variant={showcase.variant} />
          ) : (
            <AuthShowcasePanel variant={showcase.variant} motionKey={showcase.motionKey} />
          )
        }
      >
        {flow.step === "sign-in" ? (
          <div className="mb-6">
            {showSessionProbeSkeleton ? (
              <AuthMethodTabsSkeleton />
            ) : (
              <AuthMethodTabs
                activeTab={flow.tab}
                onChangeTab={flow.handleTabChange}
                onPreloadStaff={preloadStaffIdForm}
              />
            )}
          </div>
        ) : null}

        {!showSessionProbeSkeleton && flow.error ? (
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

      {process.env.NODE_ENV === "development" ? (
        <AuthPreviewBar
          activePreset={flow.activePreset}
          onSelectPreset={flow.handleSelectPreset}
          skeletonPinned={flow.skeletonPinned}
          onToggleSkeletonPin={flow.handleToggleSkeletonPin}
          onReplaySkeleton={flow.handleReplaySkeleton}
        />
      ) : null}
    </>
  );
}
