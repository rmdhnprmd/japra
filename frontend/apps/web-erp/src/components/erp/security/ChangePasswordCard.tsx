"use client";

import { Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateProfilePassword } from "@/lib/workspace/workspaceClient";

interface ChangePasswordCardProps {
  isTenantAdmin: boolean;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function ChangePasswordCard({
  isTenantAdmin,
  onBeforeSubmit,
  onError,
  onSuccess,
}: ChangePasswordCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        updateProfilePassword({
          current_password: curPassword,
          new_password: newPassword,
        }),
      {
        errorFallback: "Failed to update password.",
        onError: (res) => onError(res.data, "Failed to update password."),
        onSuccess: async () => {
          setCurPassword("");
          setNewPassword("");
          await onSuccess("Updated account password.");
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={Lock}
        title="Change Password"
        headerBorder={false}
        className="space-y-3"
      >
      <p className="text-xs text-muted">
        {isTenantAdmin
          ? "Admin and Co-Admin passwords require at least 10 characters, including uppercase, lowercase, a number, and a symbol."
          : "Branch staff passwords require at least 8 alphanumeric characters (letters and numbers)."}
      </p>
      <ErpFormField
        htmlFor="security-cur-password"
        label="Current Password"
        size="compact"
        labelTone="muted"
      >
        <ErpInput
          id="security-cur-password"
          type="password"
          required
          value={curPassword}
          onChange={(e) => setCurPassword(e.target.value)}
        />
      </ErpFormField>
      <ErpFormField
        htmlFor="security-new-password"
        label="New Password"
        size="compact"
        labelTone="muted"
      >
        <ErpInput
          id="security-new-password"
          type="password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </ErpFormField>
      <ErpButton type="submit" variant="cta" disabled={isPending} className="min-h-9">
        Save Password
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
