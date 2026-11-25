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
        onError(res.data, "Gagal mengubah kata sandi.");
        return;
      }
      setCurPassword("");
      setNewPassword("");
      await onSuccess("Kata sandi akun berhasil diperbarui.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <Lock className="size-4 text-accent" aria-hidden />
        <span>Ubah Kata Sandi</span>
      </h2>
      <p className="text-xs text-muted">
        {isTenantAdmin
          ? "Admin/Co-Admin wajib minimal 10 karakter (huruf besar, huruf kecil, angka, dan simbol)."
          : "Staf cabang wajib minimal 8 karakter alfanumerik (huruf dan angka)."}
      </p>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Kata Sandi Saat Ini</label>
        <input
          type="password"
          required
          value={curPassword}
          onChange={(e) => setCurPassword(e.target.value)}
          className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-muted">Kata Sandi Baru</label>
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
        Simpan Kata Sandi
      </button>
    </form>
  );
}
