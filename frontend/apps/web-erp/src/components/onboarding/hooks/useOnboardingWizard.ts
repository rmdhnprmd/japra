"use client";

import type { EntityType, OnboardingStateDto } from "@japra/api-contract";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  fetchOnboardingState,
  launchWorkspace,
  purgeOnboardingSampleData,
  saveOnboardingStep1,
  saveOnboardingStep2,
  saveOnboardingStep3,
  saveOnboardingStep4,
  saveOnboardingStep5,
  saveOnboardingStep6,
} from "@/lib/onboarding/onboardingClient";
import { INITIAL_ONBOARDING_FORM } from "../onboardingConstants";
import {
  buildStep1Payload,
  buildStep3Payload,
  buildStep6Payload,
  clampInitialStep,
  extractApiError,
  hydrateFormFromDto,
} from "../onboardingMappers";
import type {
  OnboardingFormState,
  Step1FormState,
  Step2FormState,
  Step3FormState,
  Step5FormState,
  Step6FormState,
} from "../onboardingTypes";

export function useOnboardingWizard(initialStep?: number) {
  const [step, setStep] = useState<number>(() => clampInitialStep(initialStep));
  const [serverState, setServerState] = useState<OnboardingStateDto | null>(null);
  const [form, setForm] = useState<OnboardingFormState>(INITIAL_ONBOARDING_FORM);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [launched, setLaunched] = useState(false);
  const [isPending, startTransition] = useTransition();

  const applyServerDto = useCallback(
    (dto: OnboardingStateDto) => {
      setServerState(dto);
      if (!initialStep && dto.onboarding_step) {
        setStep(dto.onboarding_step);
      }
      setForm((prev) => hydrateFormFromDto(prev, dto));
    },
    [initialStep],
  );

  const hydrateFromServer = useCallback(async () => {
    const res = await fetchOnboardingState();
    if (!res.ok) return;
    applyServerDto(res.data);
  }, [applyServerDto]);

  const handleHandoffExchanged = useCallback(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  useEffect(() => {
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

  const { entityType, sodProfile, isSingleApprover } = form.step1;
  const totalSteps = isSingleApprover && entityType === "UMKM" && sodProfile === "LIGHT" ? 6 : 7;
  const displayStepNumber = totalSteps === 6 && step > 5 ? step - 1 : step;

  const updateStep1 = useCallback((patch: Partial<Step1FormState>) => {
    setForm((prev) => ({ ...prev, step1: { ...prev.step1, ...patch } }));
  }, []);

  const handleEntityChange = useCallback((nextEntity: EntityType) => {
    setForm((prev) => ({
      ...prev,
      step1: {
        ...prev.step1,
        entityType: nextEntity,
        sodProfile: nextEntity === "UMKM" ? "LIGHT" : "STRICT",
        isSingleApprover: nextEntity === "UMKM",
      },
    }));
  }, []);

  const updateStep2 = useCallback((patch: Partial<Step2FormState>) => {
    setForm((prev) => ({ ...prev, step2: { ...prev.step2, ...patch } }));
  }, []);

  const updateStep3 = useCallback((patch: Partial<Step3FormState>) => {
    setForm((prev) => ({ ...prev, step3: { ...prev.step3, ...patch } }));
  }, []);

  const updateStep5 = useCallback((patch: Partial<Step5FormState>) => {
    setForm((prev) => ({ ...prev, step5: { ...prev.step5, ...patch } }));
  }, []);

  const updateStep6 = useCallback((patch: Partial<Step6FormState>) => {
    setForm((prev) => ({ ...prev, step6: { ...prev.step6, ...patch } }));
  }, []);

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

  function submitStep1(e: React.FormEvent) {
    e.preventDefault();
    submitStep(() => saveOnboardingStep1(buildStep1Payload(form.step1)), "Failed to save Step 1.", () => 2);
  }

  function submitStep2(e: React.FormEvent) {
    e.preventDefault();
    submitStep(
      () => saveOnboardingStep2({ name: form.step2.unitName, unit_type: form.step2.unitType }),
      "Failed to save Step 2.",
      () => 3,
    );
  }

  function submitStep3(e: React.FormEvent) {
    e.preventDefault();
    submitStep(() => saveOnboardingStep3(buildStep3Payload(form.step3)), "Failed to save Step 3.", () => 4);
  }

  function submitStep4(e: React.FormEvent) {
    e.preventDefault();
    submitStep(
      () =>
        saveOnboardingStep4({
          enabled_addons: form.step4.enabledAddons,
          active_roles: form.step4.activeRoles,
        }),
      "Failed to save Step 4.",
      (data) => Number(data.next_step ?? 5),
    );
  }

  function submitStep5(e: React.FormEvent) {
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
        setErrorMessage("Failed to purge sample data. Only Trial workspaces can purge sample data.");
        return;
      }
      setStatusMessage(
        `Sample data cleared cleanly (${res.data.total_deleted_rows} sample rows purged via app_compliance_worker).`,
      );
      await hydrateFromServer();
    });
  }

  return {
    step,
    setStep,
    serverState,
    form,
    statusMessage,
    errorMessage,
    launched,
    isPending,
    totalSteps,
    displayStepNumber,
    handleHandoffExchanged,
    updateStep1,
    handleEntityChange,
    updateStep2,
    updateStep3,
    updateStep5,
    updateStep6,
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
