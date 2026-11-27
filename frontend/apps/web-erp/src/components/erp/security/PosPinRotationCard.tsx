"use client";

import { Smartphone } from "lucide-react";
import { useState, useTransition } from "react";
import { updateProfilePosPin } from "@/lib/workspace/workspaceClient";

interface PosPinRotationCardProps {
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string) => Promise<void> | void;
}

export function PosPinRotationCard({
  onBeforeSubmit,
  onError,
  onSuccess,
}: PosPinRotationCardProps) {
  const [isPending, startTransition] = useTransition();
  const [posPinPassword, setPosPinPassword] = useState("");
  const [newPosPin, setNewPosPin] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();
    startTransition(async () => {
      const res = await updateProfilePosPin({
        current_password: posPinPassword,
        new_pos_pin: newPosPin,
      });
      if (!res.ok) {
        onError(res.data, "Failed to rotate POS PIN.");
        return;
      }
      setPosPinPassword("");
      setNewPosPin("");
      await onSuccess("Rotated 6-digit POS PIN and updated the verifier version.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <Smartphone className="size-4 text-accent" aria-hidden />
        <span>Rotate 6-Digit POS PIN</span>
      </h2>
      <p className="text-xs text-muted">
        Use this PIN to pair cashier devices, authorize offline Branch Manager voids and discounts,
        and open cash drawers. Rotating the PIN updates the verifier version.
      </p>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Confirm Account Password</label>
        <input
          type="password"
          required
          value={posPinPassword}
          onChange={(e) => setPosPinPassword(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-muted">New 6-Digit POS PIN</label>
        <input
          type="password"
          required
          inputMode="numeric"
          maxLength={6}
          value={newPosPin}
          onChange={(e) => setNewPosPin(e.target.value.replace(/\D/g, ""))}
          placeholder="e.g. 482910"
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
        />
      </div>
      <button
        type="submit"
        disabled={isPending || newPosPin.length !== 6}
        className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-4 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50"
      >
        Rotate POS PIN
      </button>
    </form>
  );
}
