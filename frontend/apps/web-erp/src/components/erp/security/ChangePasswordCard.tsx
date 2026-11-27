"use client";

import { Lock } from "lucide-react";
import { useState, useTransition } from "react";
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
  const [isPending, startTransition] = useTransition();
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateProfilePassword({
        current_password: curPassword,
        new_password: newPassword,
      });
      if (!res.ok) {
        onError(res.data, "Failed to update password.");
        return;
      }
      setCurPassword("");
      setNewPassword("");
      await onSuccess("Updated account password.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <Lock className="size-4 text-accent" aria-hidden />
        <span>Change Password</span>
      </h2>
      <p className="text-xs text-muted">
        {isTenantAdmin
          ? "Admin and Co-Admin passwords require at least 10 characters, including uppercase, lowercase, a number, and a symbol."
          : "Branch staff passwords require at least 8 alphanumeric characters (letters and numbers)."}
      </p>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Current Password</label>
        <input
          type="password"
          required
          value={curPassword}
          onChange={(e) => setCurPassword(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-muted">New Password</label>
        <input
          type="password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-9 items-center rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
      >
        Save Password
      </button>
    </form>
  );
}
