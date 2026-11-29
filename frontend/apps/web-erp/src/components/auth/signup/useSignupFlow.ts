"use client";

import { useRouter } from "next/navigation";
import { useMemo, useReducer, useTransition, type FormEvent } from "react";
import { signUpTrialTenant } from "@/lib/auth/signupClient";
import type { PlanIntent } from "@/lib/auth/signupTypes";
import { useSkeletonTransition } from "../hooks/useSkeletonTransition";
import { evaluatePasswordPolicy } from "./passwordPolicy";
import { createInitialSignupState, signupFlowReducer } from "./signupFlowReducer";
import type { SignupPreviewPresetId } from "./signupPreviewPresets";
import { validateSignupInput } from "./signupValidation";

export function useSignupFlow() {
  const router = useRouter();
  const [state, dispatch] = useReducer(signupFlowReducer, undefined, createInitialSignupState);
  const [isPending, startTransition] = useTransition();
  const { skeletonPinned, showSkeleton, handleToggleSkeletonPin, handleReplaySkeleton } =
    useSkeletonTransition();

  const passwordEval = useMemo(() => evaluatePasswordPolicy(state.password), [state.password]);

  const dispatchHandlers = useMemo(
    () => ({
      handlePlanResolved: (planIntent: PlanIntent) =>
        dispatch({ type: "RESOLVE_PLAN", planIntent }),
      handleSelectPreset: (preset: SignupPreviewPresetId) =>
        dispatch({ type: "SELECT_PRESET", preset }),
      handleTurnstileToken: (token: string | null) =>
        dispatch({ type: "SET_TURNSTILE_TOKEN", token }),
      handleFullNameChange: (value: string) => dispatch({ type: "SET_FULL_NAME", value }),
      handleEmailChange: (value: string) => dispatch({ type: "SET_EMAIL", value }),
      handlePhoneChange: (value: string) => dispatch({ type: "SET_PHONE", value }),
      handlePasswordChange: (value: string) => dispatch({ type: "SET_PASSWORD", value }),
      handleConsentChange: (checked: boolean) => dispatch({ type: "SET_CONSENT", checked }),
      handleDismissError: () => dispatch({ type: "DISMISS_ERROR" }),
    }),
    [],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    dispatch({ type: "PREPARE_SUBMIT" });

    const validation = validateSignupInput({
      fullName: state.fullName,
      email: state.email,
      phoneInput: state.phoneInput,
      passwordValid: passwordEval.isValid,
      turnstileToken: state.turnstileToken,
      uupdpAccepted: state.uupdpAccepted,
    });

    if (!validation.ok) {
      dispatch({
        type: "SET_VALIDATION_FAILURE",
        field: validation.field,
        message: validation.message,
      });
      return;
    }

    startTransition(async () => {
      const outcome = await signUpTrialTenant({
        fullName: validation.trimmedName,
        email: validation.trimmedEmail,
        phoneNumber: validation.normalizedPhone,
        password: state.password,
        selectedPlanIntent: state.planIntent,
        turnstileToken: validation.turnstileToken,
      });

      if (outcome.status === "error") {
        dispatch({ type: "SUBMIT_ERROR", error: outcome.error });
        return;
      }

      dispatch({ type: "SUBMIT_SUCCESS", data: outcome.data });
      router.replace(outcome.data.redirectPath);
    });
  };

  return {
    ...state,
    isPending,
    skeletonPinned,
    showSkeleton,
    passwordEval,
    handleToggleSkeletonPin,
    handleReplaySkeleton,
    handleSubmit,
    ...dispatchHandlers,
  };
}
