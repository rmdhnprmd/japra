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
      label="Product Photo (Optional)"
      hint="4:3 auto-crop · PNG/JPG/WEBP max 2 MB"
      value={imageDataUrl}
      preview={
        <div className="aspect-[4/3] w-36 shrink-0 overflow-hidden rounded-xl border border-line bg-surface">
          <ProductThumbnail
            imageDataUrl={imageDataUrl}
            iconKey={categoryIconKey}
            name={productName.trim() || "New Product"}
            categoryLabel={categoryName}
            size="card"
          />
        </div>
      }
      uploadedDescription="Custom photo ready. Automatically optimized to 320×240 WebP for 72-hour offline POS."
      emptyDescription="No photo uploaded yet. POS cards display the category placeholder automatically."
      uploadLabel="Upload Photo"
      replaceLabel="Replace Photo"
      disabled={disabled}
      onChange={onChange}
    />
  );
}
