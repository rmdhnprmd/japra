"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpFormField, ErpInput } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  ErpModalError,
  ErpModalFooter,
  ErpModalFrame,
} from "@/components/erp/shared/overlays/ErpModalFrame";
import { ErpModal } from "@/components/erp/shared/overlays/ErpOverlay";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { updateMember, type UpdateMemberPayload } from "@/lib/workspace/workspaceClient";

export interface MemberContactUpdateResult {
  emailChanged: boolean;
  email: string | null;
  phoneChanged: boolean;
  phoneNumber: string | null;
}

interface EditMemberEmailModalProps {
  member: MemberSummaryDto;
  open: boolean;
  isSelf: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onUpdated: (member: MemberSummaryDto, result: MemberContactUpdateResult) => Promise<void> | void;
}

export function EditMemberEmailModal({
  member,
  open,
  isSelf,
  onClose,
  onExited,
  onBeforeSubmit,
  onError,
  onUpdated,
}: EditMemberEmailModalProps) {
  const {
    submitting: isPending,
    errorMessage: localError,
    setErrorMessage: setLocalError,
    runMutation,
  } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [email, setEmail] = useState(member.email ?? "");
  const [phoneNumber, setPhoneNumber] = useState(member.phone_number ?? "");

  const normalizedEmail = email.trim().toLowerCase();
  const previousEmail = (member.email ?? "").trim().toLowerCase();
  const emailChanged = normalizedEmail !== previousEmail;

  const normalizedPhone = phoneNumber.trim();
  const previousPhone = (member.phone_number ?? "").trim();
  const phoneChanged = normalizedPhone !== previousPhone;

  const isEmailClearedWhenRequired = Boolean(previousEmail) && !normalizedEmail;
  const hasChanges = emailChanged || phoneChanged;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (isEmailClearedWhenRequired) {
      setLocalError("Work email address cannot be cleared once set.");
      return;
    }
    if (!hasChanges) {
      return;
    }

    const payload: UpdateMemberPayload = {};
    if (emailChanged && normalizedEmail) {
      payload.email = normalizedEmail;
    }
    if (phoneChanged) {
      payload.phone_number = normalizedPhone || null;
    }

    await runMutation(() => updateMember(member.id, payload), {
      errorFallback: "Failed to update member contact details.",
      onError: (res) => {
        onError(res.data, "Failed to update member contact details.");
        onClose();
      },
      onSuccess: () =>
        onUpdated(member, {
          emailChanged,
          email: normalizedEmail || member.email,
          phoneChanged,
          phoneNumber: normalizedPhone || null,
        }),
    });
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-member-email-title"
      panelClassName="w-full max-w-md"
    >
      <ErpModalFrame
        titleId="edit-member-email-title"
        title={
          <span className="flex items-center gap-2">
            <Mail className="size-4 text-accent" aria-hidden />
            <span>Edit Member Contact</span>
          </span>
        }
        subtitle={`${member.full_name} · ${member.roles.map((r) => r.name).join(", ")}`}
        onClose={onClose}
        closeDisabled={isPending}
        closeIconOnly
        scrollable={false}
      >
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div className="rounded-xl border border-line bg-bg/70 p-3 text-[11px] text-muted">
            <p>
              Current email:{" "}
              <span className="font-mono font-medium text-ink">
                {member.email ?? "Not set (Direct Staff ID account)"}
              </span>
            </p>
            <p className="mt-0.5">
              Current phone:{" "}
              <span className="font-mono font-medium text-ink">
                {member.phone_number?.trim() || "Not set"}
              </span>
            </p>
            <p className="mt-1">
              {isSelf
                ? "Email updates verify global uniqueness (1 Email = 1 Tenant); phone updates are logged without signing you out."
                : "Updating the email verifies global uniqueness (1 Email = 1 Tenant) and revokes this member's active sessions. Updating only the phone number keeps active sessions intact."}
            </p>
          </div>

          <ErpFormField
            htmlFor="member-email-input"
            label={previousEmail ? "Work Email" : "Work Email (Optional for Staff ID)"}
            size="compact"
            labelTone="muted"
            required={Boolean(previousEmail)}
          >
            <ErpInput
              id="member-email-input"
              type="email"
              required={Boolean(previousEmail)}
              maxLength={255}
              mono
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setLocalError(null);
              }}
              placeholder="name@company.co.id"
            />
          </ErpFormField>

          <ErpFormField
            htmlFor="member-phone-input"
            label="Phone / WhatsApp (Optional)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="member-phone-input"
              type="tel"
              maxLength={40}
              mono
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                setLocalError(null);
              }}
              placeholder="0812-3456-7890"
            />
          </ErpFormField>

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitDisabled={!hasChanges || isEmailClearedWhenRequired}
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Save Contact"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
