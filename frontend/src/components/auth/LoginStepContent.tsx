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

/** Renders the active authentication step form/card or its matching skeleton. */
export function LoginStepContent({ flow }: { flow: LoginFlow }) {
  switch (flow.step) {
    case "sign-in":
      if (flow.showSkeleton) {
        return flow.tab === "email" ? <EmailSignInSkeleton /> : <StaffIdSignInSkeleton />;
      }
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
      if (flow.showSkeleton) {
        return <ForgotPasswordSkeleton />;
      }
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
      if (flow.showSkeleton) {
        return <TwoFactorChallengeSkeleton />;
      }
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
      if (flow.showSkeleton) {
        return <TwoFactorSetupSkeleton />;
      }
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
      if (!flow.routingResult) {
        return null;
      }
      if (flow.showSkeleton) {
        return <PostLoginPreviewSkeleton />;
      }
      return (
        <PostLoginPreviewCard routing={flow.routingResult} onReset={flow.handleBackToSignIn} />
      );
  }
}

