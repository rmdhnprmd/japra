"use client";

import type { SupplierBillDetailDto } from "@japra/api-contract";
import { Download, FileCheck2, Paperclip, Upload } from "lucide-react";
import { useRef } from "react";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SupplierBillAttachmentCardProps {
  bill: SupplierBillDetailDto;
  canUpload: boolean;
  uploading: boolean;
  downloading: boolean;
  onUpload: (file: File) => void;
  onDownload: () => void;
}

export function SupplierBillAttachmentCard({
  bill,
  canUpload,
  uploading,
  downloading,
  onUpload,
  onDownload,
}: SupplierBillAttachmentCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const hasAttachment = Boolean(bill.attachment_key?.trim());
  const isEditableStatus =
    bill.status === "DRAFT" || bill.status === "PENDING_VERIFICATION";
  const showUpload = canUpload && isEditableStatus;

  return (
    <ErpSplitFormSection
      title="Vendor Invoice Attachment"
      description="Original supplier invoice PDF or photo for 3-Way Match and Faktur Pajak verification (PDF, JPG, PNG, WebP · max 5 MB)."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {hasAttachment ? (
            <ErpButton
              type="button"
              variant="secondary"
              size="sm"
              rounded="lg"
              disabled={downloading || uploading}
              onClick={onDownload}
              className="gap-1.5"
            >
              <Download className="size-3.5" aria-hidden />
              <span>{downloading ? "Downloading..." : "Download File"}</span>
            </ErpButton>
          ) : null}
          {showUpload ? (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onUpload(file);
                }}
              />
              <ErpButton
                type="button"
                variant={hasAttachment ? "ghost" : "secondary"}
                size="sm"
                rounded="lg"
                disabled={uploading || downloading}
                onClick={() => inputRef.current?.click()}
                className="gap-1.5"
              >
                <Upload className="size-3.5" aria-hidden />
                <span>
                  {uploading
                    ? "Uploading..."
                    : hasAttachment
                      ? "Replace File"
                      : "Upload Invoice File"}
                </span>
              </ErpButton>
            </>
          ) : null}
        </div>
      }
    >
      <div className="flex items-center gap-3 rounded-xl border border-line/80 bg-bg/40 px-4 py-3 text-xs">
        {hasAttachment ? (
          <>
            <FileCheck2 className="size-4 shrink-0 text-[var(--tint-ink-mint)]" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">Vendor invoice document attached</p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                {bill.attachment_key?.split("/").pop() ?? "invoice-attachment"}
              </p>
            </div>
          </>
        ) : (
          <>
            <Paperclip className="size-4 shrink-0 text-muted" aria-hidden />
            <p className="text-muted">
              No vendor invoice file uploaded yet.
              {showUpload ? " Use Upload Invoice File to attach the original document." : ""}
            </p>
          </>
        )}
      </div>
    </ErpSplitFormSection>
  );
}
