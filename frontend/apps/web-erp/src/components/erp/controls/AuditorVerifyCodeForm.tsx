"use client";

import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/ErpFormPrimitives";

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
      <ErpFormField
        htmlFor="auditor-verify-code"
        label={
          <>
            Verify 6-Digit Code{" "}
            {devCodeHint ? <span className="font-mono text-accent">(Dev code: {devCodeHint})</span> : null}
          </>
        }
        size="compact"
      >
        <div className="mt-1 flex gap-2">
          <ErpInput
            id="auditor-verify-code"
            noMargin
            mono
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value)}
            placeholder="123456"
            className="w-36"
          />
          <ErpButton
            type="submit"
            variant="secondary"
            disabled={isPending}
            className="min-h-9 border-positive/40 bg-tint-mint px-3 font-semibold text-[var(--tint-ink-mint)] hover:opacity-90"
          >
            Verify Now
          </ErpButton>
        </div>
      </ErpFormField>
    </form>
  );
}
