"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { type FormEvent, useState } from "react";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateWorkspaceProfile } from "@/lib/workspace/workspaceClient";

interface UseCompanyBrandingFormOptions {
  tenant?: WorkspaceContextDto["tenant"] | null;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function useCompanyBrandingForm({
  tenant,
  onBeforeSubmit,
  onError,
  onSaved,
}: UseCompanyBrandingFormOptions) {
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, { errorTarget: "local", onBefore: onBeforeSubmit });
  const [displayName, setDisplayName] = useState(tenant?.display_name ?? "");
  const [draftLogo, setDraftLogo] = useState<string | null | undefined>(undefined);

  const previewLogo = draftLogo !== undefined ? draftLogo : (tenant?.logo_data_url ?? null);
  const initials = (displayName || tenant?.legal_name || "CO").trim().slice(0, 2).toUpperCase();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setLocalError("Company display name is required.");
      return;
    }
    await runMutation(
      () =>
        updateWorkspaceProfile({
          display_name: trimmedName,
          ...(draftLogo !== undefined ? { logo_data_url: draftLogo } : {}),
        }),
      {
        errorFallback: "Failed to update company branding.",
        onError: (res) => onError(res.data, "Failed to update company branding."),
        onSuccess: async () => {
          setDraftLogo(undefined);
          await onSaved("Updated company display name and logo.");
        },
      },
    );
  }

  return {
    isPending,
    displayName,
    setDisplayName,
    previewLogo,
    initials,
    localError,
    setLocalError,
    setDraftLogo,
    handleSubmit,
  };
}
