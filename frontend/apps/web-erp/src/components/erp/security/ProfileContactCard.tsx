"use client";

import { Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import {
  updateProfileContact,
  type UpdateProfileContactPayload,
} from "@/lib/workspace/workspaceClient";

interface ProfileContactCardProps {
  currentEmail: string | null;
  currentPhoneNumber: string | null;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function ProfileContactCard({
  currentEmail,
  currentPhoneNumber,
  onBeforeSubmit,
  onError,
  onSuccess,
}: ProfileContactCardProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [email, setEmail] = useState(currentEmail ?? "");
  const [phoneNumber, setPhoneNumber] = useState(currentPhoneNumber ?? "");

  const normalizedEmail = email.trim().toLowerCase();
  const previousEmail = (currentEmail ?? "").trim().toLowerCase();
  const emailChanged = normalizedEmail !== previousEmail;

  const normalizedPhone = phoneNumber.trim();
  const previousPhone = (currentPhoneNumber ?? "").trim();
  const phoneChanged = normalizedPhone !== previousPhone;

  const isEmailClearedWhenRequired = Boolean(previousEmail) && !normalizedEmail;
  const hasChanges = emailChanged || phoneChanged;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!hasChanges || isEmailClearedWhenRequired) return;

    const payload: UpdateProfileContactPayload = {};
    if (emailChanged) {
      payload.email = normalizedEmail || null;
    }
    if (phoneChanged) {
      payload.phone_number = normalizedPhone || null;
    }

    await runMutation(() => updateProfileContact(payload), {
      errorFallback: "Failed to update email and phone number.",
      onError: (res) => onError(res.data, "Failed to update email and phone number."),
      onSuccess: async (res) => {
        setEmail(res.data.email ?? "");
        setPhoneNumber(res.data.phone_number ?? "");

        const message =
          emailChanged && phoneChanged
            ? "Updated work email and phone number."
            : emailChanged
              ? "Updated work email address."
              : "Updated phone number.";
        await onSuccess(message);
      },
    });
  }

  return (
    <form onSubmit={handleSubmit} className="lg:col-span-2">
      <ErpFormSectionCard
        icon={Mail}
        title="Email & Phone Number"
        headerBorder={false}
        className="space-y-3"
      >
        <p className="text-xs text-muted">
          Your work email is globally unique and used for sign-in, while your phone / WhatsApp
          number appears as the PIC contact on purchasing and other transaction documents.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField
            htmlFor="profile-email"
            label="Work Email"
            size="compact"
            labelTone="muted"
            required={Boolean(previousEmail)}
          >
            <ErpInput
              id="profile-email"
              type="email"
              required={Boolean(previousEmail)}
              maxLength={255}
              mono
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.co.id"
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="profile-phone-number"
            label="Phone / WhatsApp (Optional)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="profile-phone-number"
              type="tel"
              maxLength={40}
              mono
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="0812-3456-7890"
            />
          </ErpFormField>
        </div>

        <ErpButton
          type="submit"
          variant="cta"
          disabled={isPending || !hasChanges || isEmailClearedWhenRequired}
          className="min-h-9"
        >
          {isPending ? "Saving..." : "Save Contact"}
        </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
