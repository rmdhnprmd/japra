"use client";

import { useState, type FormEvent } from "react";

interface AuditorVerifyCodeFormProps {
  isPending: boolean;
  devCodeHint: string | null;
  onVerify: (code: string) => Promise<boolean>;
}

export function AuditorVerifyCodeForm({
  isPending,
  devCodeHint,
  onVerify,
}: AuditorVerifyCodeFormProps) {
  const [verifyCode, setVerifyCode] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onVerify(verifyCode.trim());
    if (ok) {
      setVerifyCode("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2 border-t border-line pt-3">
      <label className="block text-[11.5px] font-medium text-ink">
        Verifikasi Kode 6 Digit{" "}
        {devCodeHint ? <span className="font-mono text-accent">(Dev code: {devCodeHint})</span> : null}
      </label>
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          required
          value={verifyCode}
          onChange={(e) => setVerifyCode(e.target.value)}
          placeholder="123456"
          className="w-36 rounded-lg border border-line bg-surface px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
        />
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-9 items-center rounded-lg border border-positive/40 bg-tint-mint px-3 text-xs font-semibold text-[var(--tint-ink-mint)] hover:opacity-90"
        >
          Verifikasi Sekarang
        </button>
      </div>
    </form>
  );
}
