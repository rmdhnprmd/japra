"use client";

import { ErpImageUploadDropzone } from "@/components/erp/shared/forms/ErpImageUploadDropzone";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";

interface CustomerAvatarUploaderProps {
  avatarDataUrl: string | null;
  customerName: string;
  disabled?: boolean;
  onChange: (nextDataUrl: string | null) => void;
}

/**
 * Customer logo / PIC avatar uploader backed by the shared ErpImageUploadDropzone.
 */
export function CustomerAvatarUploader({
  avatarDataUrl,
  customerName,
  disabled = false,
  onChange,
}: CustomerAvatarUploaderProps) {
  return (
    <ErpImageUploadDropzone
      label="Customer Avatar / Logo (Optional)"
      hint="1:1 auto-crop · PNG/JPG/WEBP max 2 MB"
      value={avatarDataUrl}
      preview={
        <ErpUserAvatar
          src={avatarDataUrl}
          name={customerName.trim() || "New Customer"}
          size="lg"
        />
      }
      uploadedDescription="Avatar ready. Automatically cropped to a 256×256 square PNG when saved."
      emptyDescription="Upload a company logo or contact photo, or leave empty to show initials."
      uploadLabel="Upload Avatar"
      replaceLabel="Replace Avatar"
      disabled={disabled}
      className="sm:col-span-2"
      onChange={onChange}
    />
  );
}
