"use client";

import { useState } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateWorkspaceLegalName } from "@/lib/workspace/workspaceClient";

interface UseEditLegalNameFormOptions {
  initialLegalName: string;
  onBeforeSubmit: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onClose: () => void;
}

export function useEditLegalNameForm({
  initialLegalName,
  onBeforeSubmit,
  onSaved,
  onClose,
}: UseEditLegalNameFormOptions) {
  const [legalName, setLegalName] = useState(initialLegalName);
  const [reason, setReason] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local", onBefore: onBeforeSubmit });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = legalName.trim();
    const trimmedPin = onlinePin.trim();

    if (trimmedName.length < 2) {
      setLocalError("Legal company name must be at least 2 characters.");
      return;
    }
    if (!/^\d{6,8}$/.test(trimmedPin)) {
      setLocalError("Enter your 6–8 digit Tenant Admin Online PIN.");
      return;
    }

    await runMutation(
      () =>
        updateWorkspaceLegalName({
          legal_name: trimmedName,
          online_pin: trimmedPin,
          reason: reason.trim() || undefined,
        }),
      {
        errorFallback: "Failed to update legal company name.",
        onSuccess: async () => {
          await onSaved(`Updated legal entity name to ${trimmedName}.`);
          onClose();
        },
      },
    );
  }

  return {
    isPending,
    legalName,
    setLegalName,
    reason,
    setReason,
    onlinePin,
    setOnlinePin,
    localError,
    handleSubmit,
  };
}
