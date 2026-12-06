"use client";

import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { ErpSheetSummaryStrip } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpUserAvatar } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export interface ErpDocumentShareSummaryCardProps {
  recipientName: string;
  recipientLabel?: string;
  recipientAvatarUrl?: string | null;
  totalAmount: number;
  amountLabel?: string;
  documentNumber: string;
  attachmentIcon: ReactNode;
  attachmentNote: string;
  lastSentPrefix?: string;
  lastSentAt?: string | null;
  lastSentTo?: string | null;
}

/**
 * Unboxed, hairline-divided document summary band for Email and WhatsApp share
 * modals. Displays the recipient (with avatar), document value in monospace,
 * official PDF attachment indicator, and prior delivery metadata.
 */
export function ErpDocumentShareSummaryCard({
  recipientName,
  recipientLabel = "Recipient",
  recipientAvatarUrl,
  totalAmount,
  amountLabel = "Document Value",
  documentNumber,
  attachmentIcon,
  attachmentNote,
  lastSentPrefix = "Last sent",
  lastSentAt,
  lastSentTo,
}: ErpDocumentShareSummaryCardProps) {
  return (
    <section className="py-5 first:pt-0 last:pb-0">
      <ErpSheetSummaryStrip
        items={[
          {
            label: recipientLabel,
            value: (
              <span className="inline-flex min-w-0 items-center gap-2">
                <ErpUserAvatar
                  src={recipientAvatarUrl}
                  name={recipientName}
                  size="xs"
                />
                <span className="truncate">{recipientName}</span>
              </span>
            ),
          },
          {
            label: amountLabel,
            value: formatIdr(totalAmount),
            mono: true,
            tone: "positive",
          },
        ]}
      />

      <div className="mt-4 flex flex-col gap-1.5 border-t border-line/70 pt-3.5 text-[11.5px] text-muted">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-accent">{attachmentIcon}</span>
          <span className="font-mono font-medium text-ink">
            {documentNumber}.pdf
          </span>
          <span aria-hidden>·</span>
          <span>{attachmentNote}</span>
        </div>

        {lastSentAt ? (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
            <Clock className="size-3 shrink-0 text-muted/80" aria-hidden />
            <span>
              {lastSentPrefix} {formatDateTimeId(lastSentAt)}
              {lastSentTo ? ` · ${lastSentTo}` : ""}
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
