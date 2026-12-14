"use client";

import { Paperclip, X } from "lucide-react";
import { useRef } from "react";

interface ErpPaymentProofFieldProps {
  id: string;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
}

/**
 * Reusable optional payment proof attachment field (PDF, JPG, PNG, WEBP up to 5 MB).
 */
export function ErpPaymentProofField({
  id,
  file,
  onChange,
  disabled = false,
  label = "Transfer Proof Attachment (Optional)",
  hint = "PDF, JPG, PNG, or WEBP up to 5 MB.",
}: ErpPaymentProofFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleClear() {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onChange(null);
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[11.5px] font-medium text-muted">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          aria-disabled={disabled}
        >
          <Paperclip className="size-3.5 text-muted" aria-hidden />
          <span className="max-w-[16rem] truncate">
            {file ? file.name : "Upload Proof (PDF / Image)"}
          </span>
        </label>
        <input
          ref={inputRef}
          id={id}
          name="payment_proof"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          disabled={disabled}
          className="sr-only"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
        {file ? (
          <button
            type="button"
            disabled={disabled}
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            <X className="size-3" aria-hidden />
            <span>Clear</span>
          </button>
        ) : null}
      </div>
      {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}
