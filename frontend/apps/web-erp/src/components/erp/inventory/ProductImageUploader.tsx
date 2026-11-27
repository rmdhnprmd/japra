"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { ProductThumbnail } from "@japra/ui/product";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);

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

  function processFile(file: File | undefined) {
    if (!file) return;
    setLocalError(null);

    if (!ALLOWED_MIME.has(file.type)) {
      setLocalError("Please choose a PNG, JPG, or WEBP image file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError("Image exceeds the 2 MB upload limit.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    processFile(e.target.files?.[0]);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    processFile(e.dataTransfer.files?.[0]);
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
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={disabled}
              onChange={handleFileChange}
              className="sr-only"
            />
            <label
              htmlFor={inputId}
              className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink transition hover:border-accent ${
                disabled ? "pointer-events-none opacity-50" : ""
              }`}
            >
              {imageDataUrl ? (
                <Upload className="size-3.5 text-muted" aria-hidden />
              ) : (
                <ImagePlus className="size-3.5 text-accent" aria-hidden />
              )}
              <span>{imageDataUrl ? "Replace Photo" : "Upload Photo"}</span>
            </label>

            {imageDataUrl ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  setLocalError(null);
                  onChange(null);
                }}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-danger-border bg-danger-soft px-2.5 text-xs font-medium text-danger-ink transition hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" aria-hidden />
                <span>Remove</span>
              </button>
            ) : null}
          </div>

          {localError ? (
            <p className="text-[11px] font-medium text-danger-ink">{localError}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
