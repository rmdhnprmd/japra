"use client";

import { UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateProfileName } from "@/lib/workspace/workspaceClient";

interface ProfileNameCardProps {
  currentFullName: string;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function ProfileNameCard({
  currentFullName,
  onBeforeSubmit,
  onError,
  onSuccess,
}: ProfileNameCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [fullName, setFullName] = useState(currentFullName);

  const trimmedName = fullName.trim();
  const isUnchanged = trimmedName === currentFullName.trim();
  const isInvalid = trimmedName.length < 2 || trimmedName.length > 150;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isInvalid || isUnchanged) return;

    await runMutation(
      () =>
        updateProfileName({
          full_name: trimmedName,
        }),
      {
        errorFallback: "Failed to update account name.",
        onError: (res) => onError(res.data, "Failed to update account name."),
        onSuccess: async (res) => {
          setFullName(res.data.full_name);
          await onSuccess("Updated account name.");
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={UserRound}
        title="Change Account Name"
        headerBorder={false}
        className="space-y-3"
      >
      <p className="text-xs text-muted">
        This name appears in the sidebar, activity log, and transaction documents you create or approve.
      </p>
      <ErpFormField
        htmlFor="profile-full-name"
        label="Full Name (2–150 characters)"
        size="compact"
        labelTone="muted"
      >
        <ErpInput
          id="profile-full-name"
          type="text"
          required
          minLength={2}
          maxLength={150}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Enter your full name"
        />
      </ErpFormField>
      <ErpButton
        type="submit"
        variant="cta"
        disabled={isPending || isInvalid || isUnchanged}
        className="min-h-9"
      >
        Save Name
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
