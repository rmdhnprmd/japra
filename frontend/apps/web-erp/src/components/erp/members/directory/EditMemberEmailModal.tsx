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
import { updateMember } from "@/lib/workspace/workspaceClient";

interface EditMemberEmailModalProps {
  member: MemberSummaryDto;
  open: boolean;
  isSelf: boolean;
  onClose: () => void;
  onExited: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onUpdated: (member: MemberSummaryDto, newEmail: string) => Promise<void> | void;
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

  const normalized = email.trim().toLowerCase();
  const previousNormalized = (member.email ?? "").trim().toLowerCase();
  const isUnchanged = normalized === previousNormalized;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!normalized) {
      setLocalError("Work email address is required.");
      return;
    }

    await runMutation(() => updateMember(member.id, { email: normalized }), {
      errorFallback: "Failed to update member email.",
      onError: (res) => {
        onError(res.data, "Failed to update member email.");
        onClose();
      },
      onSuccess: () => onUpdated(member, normalized),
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
            <span>Edit Member Work Email</span>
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
            <p className="mt-1">
              {isSelf
                ? "This verifies global uniqueness (1 Email = 1 Tenant) and records the change in the audit log."
                : "Updating the email revokes this member's active sessions, requires sign-in with the new email, and verifies global uniqueness (1 Email = 1 Tenant)."}
            </p>
          </div>

          <ErpFormField
            htmlFor="member-email-input"
            label="New Work Email"
            size="compact"
            labelTone="muted"
            required
          >
            <ErpInput
              id="member-email-input"
              type="email"
              required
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

          <ErpModalError message={localError} />

          <ErpModalFooter
            onCancel={onClose}
            submitting={isPending}
            submitDisabled={!normalized || isUnchanged}
            submitTone="cta"
            submitLabel={isPending ? "Saving..." : "Save Email"}
          />
        </form>
      </ErpModalFrame>
    </ErpModal>
  );
}
