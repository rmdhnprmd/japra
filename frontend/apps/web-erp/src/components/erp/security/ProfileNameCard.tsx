"use client";

import { UserRound } from "lucide-react";
import { useState, useTransition } from "react";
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
  const [isPending, startTransition] = useTransition();
  const [fullName, setFullName] = useState(currentFullName);

  const trimmedName = fullName.trim();
  const isUnchanged = trimmedName === currentFullName.trim();
  const isInvalid = trimmedName.length < 2 || trimmedName.length > 150;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isInvalid || isUnchanged) return;

    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateProfileName({
        full_name: trimmedName,
      });
      if (!res.ok) {
        onError(res.data, "Failed to update account name.");
        return;
      }
      setFullName(res.data.full_name);
      await onSuccess("Updated account name.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <UserRound className="size-4 text-accent" aria-hidden />
        <span>Change Account Name</span>
      </h2>
      <p className="text-xs text-muted">
        This name appears in the sidebar, activity log, and transaction documents you create or approve.
      </p>
      <div>
        <label htmlFor="profile-full-name" className="mb-1 block text-[11px] text-muted">
          Full Name (2–150 characters)
        </label>
        <input
          id="profile-full-name"
          type="text"
          required
          minLength={2}
          maxLength={150}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Enter your full name"
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={isPending || isInvalid || isUnchanged}
        className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        Save Name
      </button>
    </form>
  );
}
