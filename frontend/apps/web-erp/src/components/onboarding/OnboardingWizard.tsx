"use client";

import { Suspense } from "react";
import { HandoffExchangeEffect } from "./HandoffExchangeEffect";
import { useOnboardingWizard } from "./hooks/useOnboardingWizard";
import { OnboardingAlerts } from "./ui/OnboardingAlerts";
import { OnboardingHeader } from "./ui/OnboardingHeader";
import { OnboardingRedirectNotice } from "./ui/OnboardingRedirectNotice";
import { OnboardingFooter, OnboardingTopBar } from "./ui/OnboardingShellChrome";
import { OnboardingStepContent } from "./ui/OnboardingStepContent";

export function OnboardingWizard({ initialStep }: { initialStep?: number }) {
  const wizard = useOnboardingWizard(initialStep);

  return (
    <div className="flex min-h-svh flex-col justify-between bg-bg px-4 py-3.5 text-ink sm:px-8 lg:px-10 lg:py-4">
      <Suspense fallback={null}>
        <HandoffExchangeEffect
          onExchanged={wizard.handleHandoffExchanged}
          onError={wizard.handleHandoffError}
        />
      </Suspense>

      <OnboardingTopBar />

      <main className="mx-auto flex w-full max-w-[820px] flex-1 flex-col justify-center py-4">
        <div className="space-y-3.5">
          {!wizard.launched ? (
            <OnboardingHeader
              step={wizard.step}
              displayStepNumber={wizard.displayStepNumber}
              totalSteps={wizard.totalSteps}
              hasSampleData={Boolean(wizard.serverState?.tenant.has_sample_data)}
              isPending={wizard.isPending}
              onSelectStep={(targetStep) => wizard.setStep(targetStep)}
              onPurgeSampleData={wizard.handlePurgeSampleData}
            />
          ) : null}

          <OnboardingAlerts
            errorMessage={wizard.errorMessage}
            statusMessage={wizard.statusMessage}
          />

          <section className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-glass)] sm:p-5">
            {wizard.isRedirecting ? (
              <OnboardingRedirectNotice />
            ) : (
              <OnboardingStepContent wizard={wizard} />
            )}
          </section>
        </div>
      </main>

      <OnboardingFooter />
    </div>
  );
}
