"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";

interface ErpCreatorSignatureNoticeBoxProps {
  user: WorkspaceContextDto["user"] | undefined;
  title?: string;
  missingDescription?: string;
}

/**
 * Displays the document creator's auto-attached digital signature status or Settings setup link.
 */
export function ErpCreatorSignatureNoticeBox({
  user,
  title = "Creator Digital Signature",
  missingDescription = "Set up your signature in Settings to attach it automatically to documents you create.",
}: ErpCreatorSignatureNoticeBoxProps) {
  if (!user?.requires_signature) return null;

  return (
    <div className="mt-4 rounded-xl border border-line bg-bg/60 p-3 text-[11px]">
      {user.has_signature && user.signature_data_url ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-ink">{title}</span>
            <ErpStatusBadge tone="mint" className="px-2 text-[9.5px] font-medium">
              Auto-Attached
            </ErpStatusBadge>
          </div>
          <div className="flex h-14 items-center justify-center rounded-lg border border-line bg-white p-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={user.signature_data_url}
              alt="Your signature"
              className="max-h-11 max-w-full object-contain"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p className="font-medium text-warning-ink">Digital signature not set</p>
          <p className="text-muted">{missingDescription}</p>
          <Link
            href="/profile/security?tab=signature"
            className="inline-block font-medium text-accent hover:underline"
          >
            Set Up Signature in Settings →
          </Link>
        </div>
      )}
    </div>
  );
}
