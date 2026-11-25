"use client";

import type { FormEvent } from "react";
import { useTransition } from "react";
import {
  launchWorkspace,
  purgeOnboardingSampleData,
  saveOnboardingStep1,
  saveOnboardingStep2,
  saveOnboardingStep3,
  saveOnboardingStep4,
  saveOnboardingStep5,
  saveOnboardingStep6,
} from "@/lib/onboarding/onboardingClient";
import {
  buildStep1Payload,
  buildStep3Payload,
  buildStep6Payload,
  extractApiError,
} from "../onboardingMappers";
import type { OnboardingFormState } from "../onboardingTypes";

interface UseOnboardingActionsParams {
  form: OnboardingFormState;
  totalSteps: number;
  hydrateFromServer: () => Promise<void>;
  setStep: (step: number) => void;
  setLaunched: (launched: boolean) => void;
  setStatusMessage: (message: string | null) => void;
  setErrorMessage: (message: string | null) => void;
}

export function useOnboardingActions({
  form,
  totalSteps,
  hydrateFromServer,
  setStep,
  setLaunched,
  setStatusMessage,
  setErrorMessage,
}: UseOnboardingActionsParams) {
  const [isPending, startTransition] = useTransition();

  function runAction(task: () => Promise<void>) {
    setErrorMessage(null);
    setStatusMessage(null);
    startTransition(task);
  }

  function submitStep(
    request: () => Promise<{ ok: boolean; data: Record<string, unknown> }>,
    fallbackError: string,
    getNextStep: (data: Record<string, unknown>) => number,
    preferUserMessage = false,
  ) {
    runAction(async () => {
      const res = await request();
      if (!res.ok) {
        setErrorMessage(extractApiError(res.data, fallbackError, preferUserMessage));
        return;
      }
      await hydrateFromServer();
      setStep(getNextStep(res.data));
    });
  }

  function submitStep1(e: FormEvent) {
    e.preventDefault();
    submitStep(() => saveOnboardingStep1(buildStep1Payload(form.step1)), "Failed to save Step 1.", () => 2);
  }

  function submitStep2(e: FormEvent) {
    e.preventDefault();
    submitStep(
      () => saveOnboardingStep2({ name: form.step2.unitName, unit_type: form.step2.unitType }),
      "Failed to save Step 2.",
      () => 3,
    );
  }

  function submitStep3(e: FormEvent) {
    e.preventDefault();
    submitStep(() => saveOnboardingStep3(buildStep3Payload(form.step3)), "Failed to save Step 3.", () => 4);
  }

  function submitStep4(e: FormEvent) {
    e.preventDefault();
    submitStep(
      () =>
        saveOnboardingStep4({
          enabled_addons: form.step4.enabledAddons,
          active_roles: form.step4.activeRoles,
        }),
      "Failed to save Step 4.",
      (data) => Number(data.next_step ?? (totalSteps === 6 ? 6 : 5)),
    );
  }

  function submitStep5(e: FormEvent) {
    e.preventDefault();
    submitStep(
      () =>
        saveOnboardingStep5({
          preset: form.step5.limitPreset,
          branch_sla_business_days: form.step5.branchSla,
          ta_sla_business_days: form.step5.taSla,
        }),
      "Failed to save Step 5.",
      () => 6,
    );
  }

  function submitStep6(skip: boolean) {
    submitStep(
      () => saveOnboardingStep6(buildStep6Payload(form.step6, skip)),
      "Failed to save Step 6.",
      () => 7,
      true,
    );
  }

  function handleLaunch() {
    runAction(async () => {
      const res = await launchWorkspace();
      if (!res.ok) {
        setErrorMessage(extractApiError(res.data, "Failed to launch workspace."));
        return;
      }
      setLaunched(true);
      await hydrateFromServer();
    });
  }

  function handlePurgeSampleData() {
    runAction(async () => {
      const res = await purgeOnboardingSampleData();
      if (!res.ok) {
        setErrorMessage("Could not clear sample data. Only Trial workspaces support sample data purge.");
        return;
      }
      setStatusMessage(
        `Sample data cleared (${res.data.total_deleted_rows} demo rows removed).`,
      );
      await hydrateFromServer();
    });
  }

  return {
    isPending,
    submitStep1,
    submitStep2,
    submitStep3,
    submitStep4,
    submitStep5,
    submitStep6,
    handleLaunch,
    handlePurgeSampleData,
  };
}
