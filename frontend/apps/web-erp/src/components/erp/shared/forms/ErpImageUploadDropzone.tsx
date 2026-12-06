"use client";

import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpImageFileTrigger } from "@/components/erp/shared/forms/ErpImageFileTrigger";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { readValidatedImageDataUrl } from "@/components/erp/shared/utils/imageUploadUtils";
import { cn } from "@/lib/utils";

export interface ErpImageUploadDropzoneProps {
  label: string;
  hint: string;
  value: string | null;
  preview: ReactNode;
  uploadedDescription: string;
  emptyDescription: string;
  uploadLabel?: string;
  replaceLabel?: string;
  removeLabel?: string;
  disabled?: boolean;
  className?: string;
  onChange: (nextDataUrl: string | null) => void;
}

/**
 * Reusable drag-and-drop image uploader with 2 MB / MIME client validation,
 * live preview slot, replace/remove controls, and inline error feedback.
 */
export function ErpImageUploadDropzone({
  label,
  hint,
  value,
  preview,
  uploadedDescription,
  emptyDescription,
  uploadLabel = "Upload Image",
  replaceLabel = "Replace Image",
  removeLabel = "Remove",
  disabled = false,
  className,
  onChange,
}: ErpImageUploadDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function processFile(file: File | undefined) {
    if (!file) return;
    setLocalError(null);
    try {
      const dataUrl = await readValidatedImageDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Failed to read image file.");
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    void processFile(e.dataTransfer.files?.[0]);
  }

  function handleRemove() {
    setLocalError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onChange(null);
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink">{label}</span>
        <span className="text-[11px] text-muted">{hint}</span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col gap-3 rounded-xl border border-dashed p-3 transition sm:flex-row sm:items-center",
          dragging ? "border-accent bg-accent/5" : "border-line-strong bg-bg/50",
        )}
      >
        {preview}

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11.5px] leading-relaxed text-muted">
            {value ? uploadedDescription : emptyDescription}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <ErpImageFileTrigger
              id={inputId}
              inputRef={inputRef}
              label={value ? replaceLabel : uploadLabel}
              tone="surface"
              disabled={disabled}
              className="text-xs"
              icon={
                value ? (
                  <Upload className="size-3.5 text-muted" aria-hidden />
                ) : (
                  <ImagePlus className="size-3.5 text-accent" aria-hidden />
                )
              }
              onFileSelect={processFile}
            />

            {value ? (
              <ErpButton
                type="button"
                variant="danger"
                size="sm"
                disabled={disabled}
                onClick={handleRemove}
                className="px-2.5 text-xs font-medium"
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>{removeLabel}</span>
              </ErpButton>
            ) : null}
          </div>

          {localError ? (
            <ErpCallout
              tone="danger"
              size="sm"
              role="alert"
              className="px-3 py-2 text-[11px] font-medium"
            >
              {localError}
            </ErpCallout>
          ) : null}
        </div>
      </div>
    </div>
  );
}
