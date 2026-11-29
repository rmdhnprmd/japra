"use client";

import type { ReactNode } from "react";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

interface ErpDocumentShareSummaryCardProps {
  recipientName: string;
  totalAmount: number;
  documentNumber: string;
  attachmentIcon: ReactNode;
  attachmentNote: string;
  lastSentPrefix?: string;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
}

export function ErpDocumentShareSummaryCard({
  recipientName,
  totalAmount,
  documentNumber,
  attachmentIcon,
  attachmentNote,
  lastSentPrefix = "Last sent",
  lastSentAt,
  lastSentTo,
}: ErpDocumentShareSummaryCardProps) {
  return (
    <div className="rounded-xl border border-line bg-bg/70 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-ink">{recipientName}</span>
        <span className="font-mono font-semibold text-accent">{formatIdr(totalAmount)}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
        {attachmentIcon}
        <span className="font-mono">{documentNumber}.pdf</span>
        <span>· {attachmentNote}</span>
      </div>
      {lastSentAt ? (
        <p className="mt-1 text-[11px] text-muted">
          {lastSentPrefix} {formatDateTimeId(lastSentAt)} to {lastSentTo ?? "-"}
        </p>
      ) : null}
    </div>
  );
}
