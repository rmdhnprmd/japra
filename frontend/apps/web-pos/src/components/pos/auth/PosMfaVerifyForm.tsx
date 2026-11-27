"use client";

import { PosButton, PosInput } from "@/components/pos/ui";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

interface PosMfaVerifyFormProps {
  busy: boolean;
  onSubmit: (code: string) => Promise<void>;
  onBack: () => void;
}

/** 2FA TOTP verification form shown after manager/admin email authentication requires MFA. */
export function PosMfaVerifyForm({ busy, onSubmit, onBack }: PosMfaVerifyFormProps) {
  const [mfaCode, setMfaCode] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit(mfaCode.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <PosInput
        label="Kode Autentikator 2FA (6 digit)"
        required
        mono
        inputMode="numeric"
        maxLength={32}
        placeholder="123456"
        value={mfaCode}
        onChange={(e) => setMfaCode(e.target.value)}
      />
      <PosButton
        type="submit"
        variant="primary"
        size="lg"
        loading={busy}
        leftIcon={<ShieldCheck className="size-4" aria-hidden />}
        className="w-full"
      >
        Verifikasi 2FA
      </PosButton>
      <PosButton
        type="button"
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => {
          setMfaCode("");
          onBack();
        }}
        className="w-full"
      >
        Kembali
      </PosButton>
    </form>
  );
}
