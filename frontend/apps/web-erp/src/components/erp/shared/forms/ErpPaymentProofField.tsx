"use client";

import { Paperclip, X } from "lucide-react";
import { ErpFileTrigger } from "@/components/erp/shared/forms/ErpFileTrigger";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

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
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[11.5px] font-medium text-muted">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <ErpFileTrigger
          id={id}
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          disabled={disabled}
          tone="surface"
          icon={<Paperclip className="size-3.5 text-muted" aria-hidden />}
          label={
            <span className="max-w-[16rem] truncate">
              {file ? file.name : "Upload Proof (PDF / Image)"}
            </span>
          }
          onFileSelect={(picked) => onChange(picked)}
          className="border-line px-3 py-1.5 text-xs hover:border-line-strong hover:bg-surface-2"
        />
        {file ? (
          <ErpButton
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="gap-1 text-muted hover:text-ink"
          >
            <X className="size-3" aria-hidden />
            <span>Clear</span>
          </ErpButton>
        ) : null}
      </div>
      {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}
