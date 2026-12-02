"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { ProductThumbnail } from "@japra/ui/product";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpImageFileTrigger } from "@/components/erp/shared/forms/ErpImageFileTrigger";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { readValidatedImageDataUrl } from "@/components/erp/shared/utils/imageUploadUtils";

interface ProductImageUploaderProps {
  imageDataUrl: string | null;
  productName: string;
  categoryIconKey?: ProductCategoryIconKey | null;
  categoryName?: string | null;
  disabled?: boolean;
  onChange: (nextDataUrl: string | null) => void;
}

export function ProductImageUploader({
  imageDataUrl,
  productName,
  categoryIconKey,
  categoryName,
  disabled = false,
  onChange,
}: ProductImageUploaderProps) {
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

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-ink">Product Photo (Optional)</span>
        <span className="text-[11px] text-muted">4:3 auto-crop · PNG/JPG/WEBP max 2 MB</span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col gap-3 rounded-xl border border-dashed p-3 transition sm:flex-row sm:items-center ${
          dragging ? "border-accent bg-accent/5" : "border-line-strong bg-bg/50"
        }`}
      >
        <div className="aspect-[4/3] w-36 shrink-0 overflow-hidden rounded-xl border border-line bg-surface">
          <ProductThumbnail
            imageDataUrl={imageDataUrl}
            iconKey={categoryIconKey}
            name={productName.trim() || "New Product"}
            categoryLabel={categoryName}
            size="card"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-[11.5px] leading-relaxed text-muted">
            {imageDataUrl
              ? "Custom photo ready. Automatically optimized to 320×240 WebP for 72-hour offline POS."
              : "No photo uploaded yet. POS cards display the category placeholder automatically."}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <ErpImageFileTrigger
              id={inputId}
              inputRef={inputRef}
              label={imageDataUrl ? "Replace Photo" : "Upload Photo"}
              tone="surface"
              disabled={disabled}
              className="text-xs"
              icon={
                imageDataUrl ? (
                  <Upload className="size-3.5 text-muted" aria-hidden />
                ) : (
                  <ImagePlus className="size-3.5 text-accent" aria-hidden />
                )
              }
              onFileSelect={processFile}
            />

            {imageDataUrl ? (
              <ErpButton
                variant="danger"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setLocalError(null);
                  onChange(null);
                }}
                className="px-2.5 text-xs font-medium"
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>Remove</span>
              </ErpButton>
            ) : null}
          </div>

          {localError ? (
            <ErpCallout tone="danger" size="sm" role="alert" className="px-3 py-2 text-[11px] font-medium">
              {localError}
            </ErpCallout>
          ) : null}
        </div>
      </div>
    </div>
  );
}
