"use client";

import type { ControlsOverviewDto } from "@japra/api-contract";
import { type FormEvent, useState } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  cancelAuditorEmailRotation,
  registerOrRotateAuditorEmail,
  verifyAuditorEmailCode,
} from "@/lib/workspace/workspaceClient";

interface UseAuditorEmailFormParams {
  tenant: ControlsOverviewDto["tenant"];
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

/**
 * Manages Auditor Email registration, 72-hour rotation, cancellation, and code verification state.
 */
export function useAuditorEmailForm({
  tenant,
  onBeforeAction,
  onError,
  onSuccess,
}: UseAuditorEmailFormParams) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeAction,
  });
  const [auditorInput, setAuditorInput] = useState("");
  const [auditorPin, setAuditorPin] = useState("");
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setDevCodeHint(null);
    await runMutation(
      () =>
        registerOrRotateAuditorEmail({
          auditor_email: auditorInput.trim(),
          online_pin: auditorPin.trim() || undefined,
        }),
      {
        errorFallback: "Failed to save Auditor Email.",
        onError: (res) => onError(res.data, "Failed to save Auditor Email."),
        onSuccess: async (res) => {
          if (typeof res.data.dev_verification_code === "string") {
            setDevCodeHint(res.data.dev_verification_code);
          }
          setAuditorPin("");
          await onSuccess(String(res.data.message ?? "Updated Auditor Email."));
        },
      },
    );
  }

  function handleVerify(code: string): Promise<boolean> {
    return runMutation(() => verifyAuditorEmailCode(code), {
      errorFallback: "Invalid verification code.",
      onError: (res) => onError(res.data, "Invalid verification code."),
      onSuccess: async () => {
        setDevCodeHint(null);
        await onSuccess("Verified Auditor Email. Independent oversight is now active.");
      },
    });
  }

  async function handleCancelRotation() {
    await runMutation(() => cancelAuditorEmailRotation(), {
      errorFallback: "Failed to cancel Auditor Email rotation.",
      onError: (res) => onError(res.data, "Failed to cancel Auditor Email rotation."),
      onSuccess: () =>
        onSuccess("Canceled 72-hour Auditor Email rotation. The existing auditor address remains active."),
    });
  }

  const showPinField =
    tenant.auditor_email_status === "VERIFIED" ||
    tenant.auditor_email_status === "ROTATION_PENDING";
  const showVerifyForm =
    tenant.auditor_email_status === "PENDING_VERIFICATION" ||
    tenant.auditor_email_status === "ROTATION_PENDING";

  return {
    isPending,
    auditorInput,
    setAuditorInput,
    auditorPin,
    setAuditorPin,
    devCodeHint,
    showPinField,
    showVerifyForm,
    handleSubmit,
    handleVerify,
    handleCancelRotation,
  };
}
