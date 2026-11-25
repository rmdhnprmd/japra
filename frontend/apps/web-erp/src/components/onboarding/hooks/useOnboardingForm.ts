"use client";

import type { BusinessUnitType, EntityType, OnboardingStateDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { INITIAL_ONBOARDING_FORM, UNIT_CATALOG_MAP } from "../onboardingConstants";
import { hydrateFormFromDto } from "../onboardingMappers";
import type {
  OnboardingFormState,
  Step1FormState,
  Step2FormState,
  Step3FormState,
  Step4FormState,
  Step5FormState,
  Step6FormState,
} from "../onboardingTypes";

export function useOnboardingForm(step: number) {
  const [form, setForm] = useState<OnboardingFormState>(INITIAL_ONBOARDING_FORM);

  const { entityType, sodProfile, isSingleApprover } = form.step1;
  const totalSteps = isSingleApprover && entityType === "UMKM" && sodProfile === "LIGHT" ? 6 : 7;
  const displayStepNumber = totalSteps === 6 && step > 5 ? step - 1 : step;

  const hydrateForm = useCallback((dto: OnboardingStateDto) => {
    setForm((prev) => hydrateFormFromDto(prev, dto));
  }, []);

  const patchStep = useCallback(
    <K extends keyof OnboardingFormState>(key: K, patch: Partial<OnboardingFormState[K]>) => {
      setForm((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
    },
    [],
  );

  const updateStep1 = useCallback(
    (patch: Partial<Step1FormState>) => patchStep("step1", patch),
    [patchStep],
  );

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
    setForm((prev) => {
      const nextStep2 = { ...prev.step2, ...patch };
      if (patch.unitType && patch.unitType !== prev.step2.unitType) {
        const catalog = UNIT_CATALOG_MAP[patch.unitType as BusinessUnitType];
        return {
          ...prev,
          step2: nextStep2,
          step4: {
            enabledAddons: catalog.defaultAddons.map((a) => a.code),
            activeRoles: catalog.defaultRoles.map((r) => r.code),
          },
        };
      }
      return { ...prev, step2: nextStep2 };
    });
  }, []);

  const updateStep3 = useCallback(
    (patch: Partial<Step3FormState>) => patchStep("step3", patch),
    [patchStep],
  );

  const updateStep4 = useCallback(
    (patch: Partial<Step4FormState>) => patchStep("step4", patch),
    [patchStep],
  );

  const updateStep5 = useCallback(
    (patch: Partial<Step5FormState>) => patchStep("step5", patch),
    [patchStep],
  );

  const updateStep6 = useCallback(
    (patch: Partial<Step6FormState>) => patchStep("step6", patch),
    [patchStep],
  );

  return {
    form,
    totalSteps,
    displayStepNumber,
    hydrateForm,
    updateStep1,
    handleEntityChange,
    updateStep2,
    updateStep3,
    updateStep4,
    updateStep5,
    updateStep6,
  };
}
