"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition, type FormEvent } from "react";
import { signUpTrialTenant } from "@/lib/auth/signupClient";
import type {
  PlanIntent,
  SignupErrorPayload,
  TenantSignupSuccess,
} from "@/lib/auth/signupTypes";
import { useSkeletonTransition } from "../hooks/useSkeletonTransition";
import {
  evaluatePasswordPolicy,
  isValidIndonesianPhone,
  normalizeIndonesianPhone,
} from "./passwordPolicy";
import {
  resolveSignupPreviewPreset,
  type SignupPreviewPresetId,
} from "./signupPreviewPresets";

export function useSignupFlow() {
  const router = useRouter();
  const [planIntent, setPlanIntent] = useState<PlanIntent>("trial");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [password, setPassword] = useState("");
  const [uupdpAccepted, setUupdpAccepted] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [showPasswordChecklist, setShowPasswordChecklist] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<SignupErrorPayload | null>(null);
  const [completed, setCompleted] = useState<TenantSignupSuccess | null>(null);
  const [activePreset, setActivePreset] = useState<SignupPreviewPresetId | null>("signup-01");
  const [isPending, startTransition] = useTransition();
  const { skeletonPinned, showSkeleton, handleToggleSkeletonPin, handleReplaySkeleton } =
    useSkeletonTransition();

  const passwordEval = useMemo(() => evaluatePasswordPolicy(password), [password]);

  const handlePlanResolved = useCallback((nextPlan: PlanIntent) => {
    setPlanIntent(nextPlan);
  }, []);

  const handleSelectPreset = useCallback((preset: SignupPreviewPresetId) => {
    const patch = resolveSignupPreviewPreset(preset);
    setActivePreset(preset);
    setPlanIntent(patch.planIntent);
    setServerError(patch.serverError);
    setCompleted(patch.completed);
    setValidationError(null);
    setConsentError(null);
  }, []);

  const handleTurnstileToken = useCallback((token: string | null) => {
    setTurnstileToken(token);
  }, []);

  const handleFullNameChange = (next: string) => {
    setFullName(next);
    if (validationError) setValidationError(null);
  };

  const handleEmailChange = (next: string) => {
    setEmail(next);
    if (validationError) setValidationError(null);
    if (serverError?.code === "EMAIL_ALREADY_REGISTERED_GLOBALLY") {
      setServerError(null);
    }
  };

  const handlePhoneChange = (next: string) => {
    setPhoneInput(next);
    if (validationError) setValidationError(null);
  };

  const handlePasswordChange = (next: string) => {
    setPassword(next);
    if (!showPasswordChecklist && next.length > 0) {
      setShowPasswordChecklist(true);
    }
    if (validationError) setValidationError(null);
  };

  const handleConsentChange = (checked: boolean) => {
    setUupdpAccepted(checked);
    if (checked) setConsentError(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setValidationError(null);
    setConsentError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setValidationError("Enter your full name (at least 2 characters).");
      return;
    }

    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setValidationError("Enter a valid work email.");
      return;
    }

    if (!isValidIndonesianPhone(phoneInput)) {
      setValidationError("Enter a valid WhatsApp or phone number (e.g., 812-3456-7890).");
      return;
    }

    if (!passwordEval.isValid) {
      setShowPasswordChecklist(true);
      setValidationError(
        "Use at least 10 characters with uppercase, lowercase, a number, and a symbol.",
      );
      return;
    }

    if (!turnstileToken) {
      setValidationError("Wait for the security check to finish.");
      return;
    }

    if (!uupdpAccepted) {
      setConsentError("Accept the Terms of Service and Privacy Policy to continue.");
      return;
    }

    const normalizedPhone = normalizeIndonesianPhone(phoneInput);

    startTransition(async () => {
      const outcome = await signUpTrialTenant({
        fullName: trimmedName,
        email: trimmedEmail,
        phoneNumber: normalizedPhone,
        password,
        selectedPlanIntent: planIntent,
        turnstileToken,
      });

      if (outcome.status === "error") {
        setServerError(outcome.error);
        return;
      }

      setCompleted(outcome.data);
      router.replace(outcome.data.redirectPath);
    });
  };

  return {
    planIntent,
    fullName,
    email,
    phoneInput,
    password,
    uupdpAccepted,
    showPasswordChecklist,
    consentError,
    validationError,
    serverError,
    completed,
    activePreset,
    isPending,
    skeletonPinned,
    showSkeleton,
    passwordEval,
    handlePlanResolved,
    handleSelectPreset,
    handleToggleSkeletonPin,
    handleReplaySkeleton,
    handleTurnstileToken,
    handleFullNameChange,
    handleEmailChange,
    handlePhoneChange,
    handlePasswordChange,
    handleConsentChange,
    handleDismissError: () => setServerError(null),
    handleSubmit,
  };
}

