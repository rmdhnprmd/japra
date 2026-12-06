"use client";

import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormButtons";
import { ErpImageFileTrigger } from "@/components/erp/shared/forms/ErpImageFileTrigger";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { readValidatedImageDataUrl } from "@/components/erp/shared/utils/imageUploadUtils";
import { cn } from "@/lib/utils";

export interface ErpAvatarUploadStripProps {
  avatarDataUrl: string | null;
  fallbackName: string;
  title?: string;
  emptyDescription?: string;
  filledDescription?: string;
  disabled?: boolean;
  onChange: (nextDataUrl: string | null) => void;
}

/**
 * Compact, hairline-framed logo / avatar upload strip for master-record forms
 * (e.g. Customer, Supplier). Supports drag-and-drop, MIME/size validation, and 1:1 crop.
 */
export function ErpAvatarUploadStrip({
  avatarDataUrl,
  fallbackName,
  title = "Company Logo or PIC Photo",
  emptyDescription = "Optional · 1:1 auto-crop · PNG, JPG, or WEBP up to 2 MB",
  filledDescription = "Ready — auto-cropped to a 256×256 square PNG on save.",
  disabled = false,
  onChange,
}: ErpAvatarUploadStripProps) {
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
      setLocalError(
        err instanceof Error ? err.message : "Failed to read image file.",
      );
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
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col gap-3 rounded-xl border px-3.5 py-3 transition sm:flex-row sm:items-center sm:justify-between",
          dragging
            ? "border-accent bg-accent/5"
            : "border-line bg-bg/45 hover:border-line-strong/80",
        )}
      >
        <div className="flex min-w-0 items-center gap-3.5">
          <ErpUserAvatar src={avatarDataUrl} name={fallbackName} size="md" />
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-ink">{title}</p>
            <p className="mt-0.5 text-[11.5px] text-muted">
              {avatarDataUrl ? filledDescription : emptyDescription}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ErpImageFileTrigger
            id={inputId}
            inputRef={inputRef}
            label={avatarDataUrl ? "Replace" : "Upload"}
            tone="surface"
            disabled={disabled}
            className="h-8 rounded-lg px-3 text-xs font-medium"
            icon={
              avatarDataUrl ? (
                <Upload className="size-3.5 text-muted" aria-hidden />
              ) : (
                <ImagePlus className="size-3.5 text-muted" aria-hidden />
              )
            }
            onFileSelect={processFile}
          />

          {avatarDataUrl ? (
            <ErpButton
              type="button"
              variant="danger"
              size="sm"
              disabled={disabled}
              onClick={handleRemove}
              className="h-8 rounded-lg px-2.5 text-xs font-medium"
            >
              <Trash2 className="size-3.5" aria-hidden />
              <span>Remove</span>
            </ErpButton>
          ) : null}
        </div>
      </div>

      {localError ? (
        <ErpCallout
          tone="danger"
          size="sm"
          role="alert"
          className="px-3 py-2 text-[11.5px] font-medium"
        >
          {localError}
        </ErpCallout>
      ) : null}
    </div>
  );
}
