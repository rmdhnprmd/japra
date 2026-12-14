"use client";

import type { ProductCategoryIconKey } from "@japra/api-contract";
import { ProductThumbnail } from "@japra/ui/product";
import { ErpImageUploadDropzone } from "@/components/erp/shared/forms/ErpImageUploadDropzone";

interface ProductImageUploaderProps {
  imageDataUrl: string | null;
  productName: string;
  categoryIconKey?: ProductCategoryIconKey | null;
  categoryName?: string | null;
  disabled?: boolean;
  onChange: (nextDataUrl: string | null) => void;
}

/**
 * Product catalog photo uploader backed by the shared ErpImageUploadDropzone.
 */
export function ProductImageUploader({
  imageDataUrl,
  productName,
  categoryIconKey,
  categoryName,
  disabled = false,
  onChange,
}: ProductImageUploaderProps) {
  return (
    <ErpImageUploadDropzone
      variant="sheet"
      label="Product Photo"
      hint="4:3 · PNG/JPG/WEBP max 2 MB"
      value={imageDataUrl}
      preview={
        <div className="aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-lg border border-line bg-surface">
          <ProductThumbnail
            imageDataUrl={imageDataUrl}
            iconKey={categoryIconKey}
            name={productName.trim() || "New Product"}
            categoryLabel={categoryName}
            size="thumb"
          />
        </div>
      }
      uploadedDescription="Custom photo ready · Optimized to 320×240 WebP for offline POS."
      emptyDescription="Optional · POS uses category icon if empty"
      uploadLabel="Upload"
      replaceLabel="Replace"
      disabled={disabled}
      onChange={onChange}
    />
  );
}
