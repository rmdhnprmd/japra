"use client";

import { CheckCircle2 } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface ActiveSignaturePreviewProps {
  currentSignatureUrl: string | null | undefined;
  updatedAt: string | null | undefined;
}

export function ActiveSignaturePreview({
  currentSignatureUrl,
  updatedAt,
}: ActiveSignaturePreviewProps) {
  return (
    <div className="space-y-2 lg:col-span-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink">Current Active Signature</p>
        {currentSignatureUrl ? (
          <ErpStatusBadge tone="mint" className="px-2 font-medium">
            <CheckCircle2 className="size-3" aria-hidden />
            Saved
          </ErpStatusBadge>
        ) : (
          <ErpStatusBadge tone="peach" className="px-2 font-medium">
            Not Set
          </ErpStatusBadge>
        )}
      </div>

      <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-line bg-white p-4">
        {currentSignatureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={currentSignatureUrl}
            alt="Active digital signature"
            className="max-h-28 max-w-full object-contain"
          />
        ) : (
          <p className="text-center text-xs text-zinc-400">
            No signature saved. Draft POs and approvals appear without a signature image.
          </p>
        )}
      </div>

      <p className="text-[11px] text-muted">
        {currentSignatureUrl && updatedAt
          ? `Last updated: ${formatDateTimeId(updatedAt)}`
          : "Use black or dark ink on a transparent or clean white background."}
      </p>
    </div>
  );
}
