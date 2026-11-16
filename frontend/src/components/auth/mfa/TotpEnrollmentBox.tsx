"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

/** Deterministic static QR visual representing otpauth://totp/JapraERP */
const QR_MATRIX_SVG = (
  <svg viewBox="0 0 21 21" className="size-24 shrink-0 text-ink" aria-label="TOTP QR code preview">
    <rect width="21" height="21" fill="white" rx="1" />
    <g fill="#16132b">
      {/* Top-left finder */}
      <path d="M1 1h7v7H1V1Zm1 1v5h5V2H2Zm1 1h3v3H3V3Z" />
      {/* Top-right finder */}
      <path d="M13 1h7v7h-7V1Zm1 1v5h5V2h-5Zm1 1h3v3h-3V3Z" />
      {/* Bottom-left finder */}
      <path d="M1 13h7v7H1v-7Zm1 1v5h5v-5H2Zm1 1h3v3H3v-3Z" />
      {/* Timing & data modules */}
      <path d="M9 1h1v2H9V1Zm2 0h1v1h-1V1Zm-1 3h2v1h-2V4ZM9 6h1v2H9V6Zm2 1h1v3h-1V7ZM1 9h2v1H1V9Zm3 0h2v1H4V9Zm3 0h3v1H7V9Zm5 0h2v1h-2V9Zm4 0h3v1h-3V9ZM9 11h2v2H9v-2Zm4 1h2v2h-2v-2Zm3-1h1v2h-1v-2Zm2 2h2v1h-2v-1Zm-7 2h2v1h-2v-1Zm3 1h2v2h-2v-2Zm3 1h3v1h-3v-1Zm-8 1h1v2H9v-2Zm3 1h2v1h-2v-1Zm4 0h2v1h-2v-1Z" />
    </g>
  </svg>
);

export function TotpEnrollmentBox({
  totpSecret,
  issuerAccount,
}: {
  totpSecret: string;
  issuerAccount: string;
}) {
  const [copiedSecret, setCopiedSecret] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopySecret = async () => {
    try {
      await navigator.clipboard.writeText(totpSecret);
      setCopiedSecret(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSecret(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      setCopiedSecret(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-bg/50 p-3 sm:flex-row sm:items-center">
      <div className="flex w-fit items-center justify-center rounded-md border border-line bg-white p-1.5">
        {QR_MATRIX_SVG}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-[11.5px] font-medium text-muted">Manual TOTP Secret Key</p>
        <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5">
          <span className="truncate font-mono text-[11.5px] font-semibold text-ink">
            {totpSecret}
          </span>
          <button
            type="button"
            onClick={handleCopySecret}
            aria-label="Copy TOTP secret key"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            {copiedSecret ? (
              <Check className="size-3.5 text-positive" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
          </button>
        </div>
        <p className="text-[11px] text-muted">Account: {issuerAccount}</p>
      </div>
    </div>
  );
}

