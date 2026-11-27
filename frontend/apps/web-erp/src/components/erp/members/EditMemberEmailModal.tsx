"use client";

import type { MemberSummaryDto } from "@japra/api-contract";
import { Mail, X } from "lucide-react";
import { useState, useTransition } from "react";
import { ErpModal } from "@/components/erp/shared/ErpOverlay";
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
  const [isPending, startTransition] = useTransition();
  const [email, setEmail] = useState(member.email ?? "");
  const [localError, setLocalError] = useState<string | null>(null);

  const normalized = email.trim().toLowerCase();
  const previousNormalized = (member.email ?? "").trim().toLowerCase();
  const isUnchanged = normalized === previousNormalized;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!normalized) {
      setLocalError("Work email address is required.");
      return;
    }

    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateMember(member.id, { email: normalized });
      if (!res.ok) {
        onError(res.data, "Failed to update member email.");
        onClose();
        return;
      }
      await onUpdated(member, normalized);
    });
  }

  return (
    <ErpModal
      open={open}
      onClose={onClose}
      onExited={onExited}
      ariaLabelledBy="edit-member-email-title"
      panelClassName="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 id="edit-member-email-title" className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <Mail className="size-4 text-accent" aria-hidden />
            <span>Edit Member Work Email</span>
          </h2>
          <p className="mt-1 text-xs text-muted">
            {member.full_name} · {member.roles.map((r) => r.name).join(", ")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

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

        <div>
          <label htmlFor="member-email-input" className="mb-1 block text-[11px] text-muted">
            New Work Email
          </label>
          <input
            id="member-email-input"
            type="email"
            required
            maxLength={255}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setLocalError(null);
            }}
            placeholder="name@company.co.id"
            className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
          />
          {localError ? <p className="mt-1 text-[11px] text-danger">{localError}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="inline-flex min-h-9 items-center rounded-lg border border-line px-3.5 text-xs font-medium text-muted hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending || !normalized || isUnchanged}
            className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Save Email"}
          </button>
        </div>
      </form>
    </ErpModal>
  );
}
