"use client";

import { Suspense } from "react";
import { HandoffExchangeEffect } from "./HandoffExchangeEffect";
import { useOnboardingWizard } from "./hooks/useOnboardingWizard";
import { OnboardingAlerts } from "./ui/OnboardingAlerts";
import { OnboardingHeader } from "./ui/OnboardingHeader";
import { OnboardingFooter, OnboardingTopBar } from "./ui/OnboardingShellChrome";
import { OnboardingShowcasePanel } from "./ui/OnboardingShowcasePanel";
import { OnboardingStepContent } from "./ui/OnboardingStepContent";

export function OnboardingWizard({ initialStep }: { initialStep?: number }) {
  const wizard = useOnboardingWizard(initialStep);

  return (
    <div className="min-h-svh bg-bg p-0 text-ink lg:grid lg:h-svh lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:gap-4 lg:overflow-hidden lg:p-4">
      <Suspense fallback={null}>
        <HandoffExchangeEffect
          onExchanged={wizard.handleHandoffExchanged}
          onError={wizard.handleHandoffError}
        />
      </Suspense>

      <div className="flex min-h-svh flex-col justify-between px-5 py-5 sm:px-8 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:px-8 lg:py-4 lg:[scrollbar-gutter:stable]">
        <OnboardingTopBar />

        <main className="mx-auto flex w-full max-w-[580px] flex-1 flex-col justify-center py-6">
          <div className="space-y-5">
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

            <section className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-glass)] sm:p-6">
              <OnboardingStepContent wizard={wizard} />
            </section>
          </div>
        </main>

        <OnboardingFooter />
      </div>

      <OnboardingShowcasePanel
        step={wizard.step}
        displayStepNumber={wizard.displayStepNumber}
        totalSteps={wizard.totalSteps}
        form={wizard.form}
        serverTenant={wizard.serverState?.tenant}
        launched={wizard.launched}
      />
    </div>
  );
}
