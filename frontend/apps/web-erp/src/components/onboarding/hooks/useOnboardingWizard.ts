"use client";

import type { OnboardingStateDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchOnboardingState } from "@/lib/onboarding/onboardingClient";
import { clampInitialStep } from "../onboardingMappers";
import { useOnboardingActions } from "./useOnboardingActions";
import { useOnboardingForm } from "./useOnboardingForm";

export function useOnboardingWizard(initialStep?: number) {
  const router = useRouter();
  const [step, setStep] = useState<number>(() => clampInitialStep(initialStep));
  const [serverState, setServerState] = useState<OnboardingStateDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [launched, setLaunched] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const launchedRef = useRef(false);

  const handleSetLaunched = useCallback((next: boolean) => {
    launchedRef.current = next;
    setLaunched(next);
  }, []);

  const formState = useOnboardingForm(step);
  const { hydrateForm } = formState;

  const applyServerDto = useCallback(
    (dto: OnboardingStateDto) => {
      const isCompleted = Boolean(dto.completed || dto.onboarding_completed_at);
      if (isCompleted && !launchedRef.current) {
        setIsRedirecting(true);
        router.replace(
          dto.tenant.status === "HARD_SUSPENDED" ? "/workspace/billing" : "/dashboard",
        );
        return;
      }

      setServerState(dto);
      if (!initialStep && dto.onboarding_step) {
        setStep(dto.onboarding_step);
      }
      hydrateForm(dto);
    },
    [hydrateForm, initialStep, router],
  );

  const hydrateFromServer = useCallback(async () => {
    const res = await fetchOnboardingState();
    if (!res.ok) return;
    applyServerDto(res.data);
  }, [applyServerDto]);

  const handleHandoffExchanged = useCallback(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  const handleHandoffError = useCallback((message: string) => {
    setErrorMessage(message);
  }, []);

  useEffect(() => {
    // Wait for HandoffExchangeEffect to exchange the single-use ticket and set the session cookie.
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("handoff_code")
    ) {
      return;
    }

    let active = true;

    void fetchOnboardingState().then((res) => {
      if (active && res.ok) {
        applyServerDto(res.data);
      }
    });

    return () => {
      active = false;
    };
  }, [applyServerDto]);

  const actions = useOnboardingActions({
    form: formState.form,
    totalSteps: formState.totalSteps,
    hydrateFromServer,
    setStep,
    setLaunched: handleSetLaunched,
    setStatusMessage,
    setErrorMessage,
  });

  return {
    step,
    setStep,
    serverState,
    form: formState.form,
    statusMessage,
    errorMessage,
    launched,
    isRedirecting,
    isPending: actions.isPending,
    totalSteps: formState.totalSteps,
    displayStepNumber: formState.displayStepNumber,
    handleHandoffExchanged,
    handleHandoffError,
    updateStep1: formState.updateStep1,
    handleEntityChange: formState.handleEntityChange,
    updateStep2: formState.updateStep2,
    updateStep3: formState.updateStep3,
    updateStep4: formState.updateStep4,
    updateStep5: formState.updateStep5,
    updateStep6: formState.updateStep6,
    submitStep1: actions.submitStep1,
    submitStep2: actions.submitStep2,
    submitStep3: actions.submitStep3,
    submitStep4: actions.submitStep4,
    submitStep5: actions.submitStep5,
    submitStep6: actions.submitStep6,
    handleLaunch: actions.handleLaunch,
    handlePurgeSampleData: actions.handlePurgeSampleData,
  };
}

export type OnboardingWizardController = ReturnType<typeof useOnboardingWizard>;
