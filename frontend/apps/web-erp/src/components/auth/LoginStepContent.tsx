"use client";

import { EmailSignInForm } from "./forms/EmailSignInForm";
import type { useLoginFlow } from "./hooks/useLoginFlow";
import {
  ForgotPasswordForm,
  PostLoginPreviewCard,
  StaffIdSignInForm,
  TwoFactorChallenge,
  TwoFactorSetupCard,
} from "./lazyAuthComponents";
import { PostLoginPreviewSkeleton } from "./skeletons/FeedbackSkeletons";
import { TwoFactorChallengeSkeleton, TwoFactorSetupSkeleton } from "./skeletons/MfaSkeletons";
import {
  EmailSignInSkeleton,
  ForgotPasswordSkeleton,
  StaffIdSignInSkeleton,
} from "./skeletons/SignInSkeletons";

export type LoginFlow = ReturnType<typeof useLoginFlow>;

function renderStepSkeleton(step: LoginFlow["step"], tab: LoginFlow["tab"]) {
  switch (step) {
    case "sign-in":
      return tab === "email" ? <EmailSignInSkeleton /> : <StaffIdSignInSkeleton />;
    case "forgot-password":
      return <ForgotPasswordSkeleton />;
    case "mfa-challenge":
      return <TwoFactorChallengeSkeleton />;
    case "mfa-setup":
      return <TwoFactorSetupSkeleton />;
    case "authenticated":
      return <PostLoginPreviewSkeleton />;
  }
}

/** Renders the active authentication step form/card or its matching skeleton. */
export function LoginStepContent({ flow }: { flow: LoginFlow }) {
  if (flow.step === "authenticated" && !flow.routingResult) {
    return null;
  }

  if (
    flow.isCheckingSession ||
    flow.showSkeleton ||
    (flow.isRedirecting && flow.step === "authenticated")
  ) {
    return renderStepSkeleton(flow.step, flow.tab);
  }

  switch (flow.step) {
    case "sign-in":
      return flow.tab === "email" ? (
        <EmailSignInForm
          key={`email-${flow.formResetKey}`}
          isPending={flow.isPending}
          onSubmitEmail={flow.handleEmailSubmit}
          onSelectSso={flow.handleSsoSelect}
          onForgotPassword={flow.handleOpenForgotPassword}
        />
      ) : (
        <StaffIdSignInForm
          key={`staff-${flow.formResetKey}`}
          isPending={flow.isPending}
          onSubmitStaff={flow.handleStaffSubmit}
        />
      );

    case "forgot-password":
      return (
        <ForgotPasswordForm
          key={`forgot-${flow.formResetKey}`}
          sentTo={flow.resetSentTo}
          isPending={flow.isPending}
          onRequestReset={flow.handlePasswordReset}
          onBackToSignIn={flow.handleBackToSignIn}
        />
      );

    case "mfa-challenge":
      return (
        <TwoFactorChallenge
          key={`mfa-${flow.challenge.identifier}-${flow.formResetKey}`}
          challenge={flow.challenge}
          isPending={flow.isPending}
          onVerify={flow.handleMfaVerify}
          onOpenSetupPreview={flow.handleOpenSetupPreview}
        />
      );

    case "mfa-setup":
      return (
        <TwoFactorSetupCard
          key={`setup-${flow.setupContext.identifier}-${flow.setupContext.mode}-${flow.formResetKey}`}
          setup={flow.setupContext}
          isPending={flow.isPending}
          onActivate={flow.handleMfaActivate}
          onSkipTrial={flow.handleSkipTrialSetup}
        />
      );

    case "authenticated":
      return flow.routingResult ? (
        <PostLoginPreviewCard routing={flow.routingResult} onReset={flow.handleBackToSignIn} />
      ) : null;
  }
}

