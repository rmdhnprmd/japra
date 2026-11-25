"use client";

import type { OnboardingWizardController } from "../hooks/useOnboardingWizard";
import { Step1LegalProfile } from "../steps/Step1LegalProfile";
import { Step2BusinessUnit } from "../steps/Step2BusinessUnit";
import { Step3FirstBranch } from "../steps/Step3FirstBranch";
import { Step4ModulesRoles } from "../steps/Step4ModulesRoles";
import { Step5LimitsSla } from "../steps/Step5LimitsSla";
import { Step6InviteTeam } from "../steps/Step6InviteTeam";
import { Step7LaunchReview } from "../steps/Step7LaunchReview";
import { OnboardingLaunchedView } from "./OnboardingLaunchedView";

export function OnboardingStepContent({ wizard }: { wizard: OnboardingWizardController }) {
  if (wizard.launched) {
    return <OnboardingLaunchedView />;
  }

  switch (wizard.step) {
    case 1:
      return (
        <Step1LegalProfile
          values={wizard.form.step1}
          isPending={wizard.isPending}
          onEntityChange={wizard.handleEntityChange}
          onChange={wizard.updateStep1}
          onSubmit={wizard.submitStep1}
        />
      );
    case 2:
      return (
        <Step2BusinessUnit
          values={wizard.form.step2}
          isPending={wizard.isPending}
          onChange={wizard.updateStep2}
          onBack={() => wizard.setStep(1)}
          onSubmit={wizard.submitStep2}
        />
      );
    case 3:
      return (
        <Step3FirstBranch
          values={wizard.form.step3}
          isPending={wizard.isPending}
          onChange={wizard.updateStep3}
          onBack={() => wizard.setStep(2)}
          onSubmit={wizard.submitStep3}
        />
      );
    case 4:
      return (
        <Step4ModulesRoles
          unitType={wizard.form.step2.unitType}
          values={wizard.form.step4}
          totalSteps={wizard.totalSteps}
          isPending={wizard.isPending}
          onChange={wizard.updateStep4}
          onBack={() => wizard.setStep(3)}
          onSubmit={wizard.submitStep4}
        />
      );
    case 5:
      return (
        <Step5LimitsSla
          values={wizard.form.step5}
          isPending={wizard.isPending}
          onChange={wizard.updateStep5}
          onBack={() => wizard.setStep(4)}
          onSubmit={wizard.submitStep5}
        />
      );
    case 6:
      return (
        <Step6InviteTeam
          values={wizard.form.step6}
          isPending={wizard.isPending}
          onChange={wizard.updateStep6}
          onBack={() => wizard.setStep(wizard.totalSteps === 6 ? 4 : 5)}
          onSubmit={wizard.submitStep6}
        />
      );
    default:
      return (
        <Step7LaunchReview
          step1={wizard.form.step1}
          step2={wizard.form.step2}
          step3={wizard.form.step3}
          step4={wizard.form.step4}
          step5={wizard.form.step5}
          totalSteps={wizard.totalSteps}
          serverTenant={wizard.serverState?.tenant}
          invitedStaffCount={wizard.serverState?.invited_staff?.length ?? 0}
          isPending={wizard.isPending}
          onBack={() => wizard.setStep(6)}
          onLaunch={wizard.handleLaunch}
        />
      );
  }
}
