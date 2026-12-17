"use client";

import { Paperclip, Upload, X } from "lucide-react";
import { ErpFileTrigger } from "@/components/erp/shared/forms/ErpFileTrigger";
import { ErpButton, ErpFormField } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SupplierBillAttachmentFieldProps {
  idPrefix: string;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

export function SupplierBillAttachmentField({
  idPrefix,
  file,
  onChange,
  disabled = false,
}: SupplierBillAttachmentFieldProps) {
  return (
    <ErpFormField
      htmlFor={`${idPrefix}-attachment`}
      label="Vendor Invoice / Faktur Pajak File (Optional)"
      className="sm:col-span-2"
      hint="PDF, JPG, PNG, or WebP up to 5 MB. Uploaded automatically after saving the bill."
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-line bg-bg/35 px-3.5 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-muted">
          <Paperclip className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate font-mono text-ink">
            {file ? file.name : "No file selected"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {file ? (
            <ErpButton
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => onChange(null)}
              className="gap-1 text-danger"
            >
              <X className="size-3" aria-hidden />
              <span>Remove</span>
            </ErpButton>
          ) : null}
          <ErpFileTrigger
            id={`${idPrefix}-attachment`}
            accept=".pdf,image/jpeg,image/png,image/webp"
            disabled={disabled}
            size="compact"
            tone="surface"
            icon={<Upload className="size-3" aria-hidden />}
            label={file ? "Change File" : "Choose File"}
            onFileSelect={(picked) => onChange(picked)}
          />
        </div>
      </div>
    </ErpFormField>
  );
}
