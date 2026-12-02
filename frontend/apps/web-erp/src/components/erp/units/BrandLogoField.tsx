"use client";

import { ImageIcon, Trash2 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpImageFileTrigger } from "@/components/erp/shared/forms/ErpImageFileTrigger";
import { resizeLogoFileToDataUrl } from "@/lib/workspace/logoUploadUtils";

interface BrandLogoFieldProps {
  inputId: string;
  previewLogo: string | null;
  alt: string;
  fallbackText?: string;
  emptyLabel?: string;
  removeLabel?: string;
  helperText?: string;
  disabled?: boolean;
  onSelectLogo: (dataUrl: string) => void;
  onRemoveLogo: () => void;
  onError: (message: string) => void;
}

export function BrandLogoField({
  inputId,
  previewLogo,
  alt,
  fallbackText,
  emptyLabel,
  removeLabel = "Remove",
  helperText,
  disabled,
  onSelectLogo,
  onRemoveLogo,
  onError,
}: BrandLogoFieldProps) {
  async function handleFileSelect(file: File) {
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      onSelectLogo(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to process logo image.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex h-15 min-w-28 max-w-48 items-center justify-center rounded-xl border border-line bg-bg px-3 py-1.5">
        {previewLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewLogo} alt={alt} className="max-h-13 max-w-44 object-contain" />
        ) : fallbackText ? (
          <div className="flex items-center gap-2 text-muted">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--cta-bg)] font-mono text-xs font-semibold text-[var(--cta-ink)]">
              {fallbackText}
            </span>
            <ImageIcon className="size-4 opacity-60" aria-hidden />
          </div>
        ) : (
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <ImageIcon className="size-3.5" aria-hidden />
            <span>{emptyLabel ?? "No logo set"}</span>
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <ErpImageFileTrigger
            id={inputId}
            label="Upload Logo"
            disabled={disabled}
            onFileSelect={handleFileSelect}
          />
          {previewLogo ? (
            <ErpButton
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={onRemoveLogo}
              className="min-h-8 gap-1 border-line bg-transparent px-2.5 text-[11.5px] font-normal text-muted hover:text-ink"
            >
              <Trash2 className="size-3" aria-hidden />
              <span>{removeLabel}</span>
            </ErpButton>
          ) : null}
        </div>
        {helperText ? <p className="text-[11px] text-muted">{helperText}</p> : null}
      </div>
    </div>
  );
}
