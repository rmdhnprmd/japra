"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import { Ban, Download, Eye, Printer, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { resolveAdjustmentStatusTone } from "./adjustmentUtils";

interface AdjustmentMobileCardsProps {
  adjustments: StockAdjustmentDto[];
  canMutate: boolean;
  submitting: boolean;
  downloadingPdf: boolean;
  onPreviewPrint: (adj: StockAdjustmentDto) => void;
  onDownloadPdf: (adj: StockAdjustmentDto) => void;
  onSubmitDraft: (adj: StockAdjustmentDto) => void;
  onCancelDraft: (adj: StockAdjustmentDto) => void;
}

export function AdjustmentMobileCards({
  adjustments,
  canMutate,
  submitting,
  downloadingPdf,
  onPreviewPrint,
  onDownloadPdf,
  onSubmitDraft,
  onCancelDraft,
}: AdjustmentMobileCardsProps) {
  const router = useRouter();

  return (
    <div className="space-y-3 lg:hidden">
      {adjustments.map((adj) => {
        const isDraft = adj.status === "DRAFT";
        return (
          <ErpDocumentCard
            key={adj.id}
            documentNumber={
              <Link
                href={`/inventory/adjustments/${adj.id}`}
                className="font-mono text-xs font-semibold text-accent hover:underline"
              >
                {adj.adjustment_number}
              </Link>
            }
            badges={
              <div className="flex flex-wrap gap-1.5">
                <ErpStatusBadge tone="neutral" mono={false}>
                  {formatEnumLabel(adj.reason_code)}
                </ErpStatusBadge>
                <ErpStatusBadge
                  tone={resolveAdjustmentStatusTone(adj.status)}
                  mono={false}
                >
                  {formatEnumLabel(adj.status)}
                </ErpStatusBadge>
              </div>
            }
            subtitle={adj.branch_name ?? "Branch"}
            meta={`Date ${formatDateId(adj.adjustment_date, "—")} · ${adj.lines.length} SKUs`}
            creatorSlot={
              adj.created_by_name ? (
                <ErpUserCell name={adj.created_by_name} />
              ) : null
            }
            totalAmount={
              <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                {adj.total_value_impact > 0 ? "+" : ""}
                {formatIdr(adj.total_value_impact)}
              </span>
            }
            detailHref={`/inventory/adjustments/${adj.id}`}
            quickActions={[
              {
                id: "view",
                label: "View Details",
                icon: Eye,
                onSelect: () => router.push(`/inventory/adjustments/${adj.id}`),
              },
              {
                id: "print",
                label: "Print Voucher",
                icon: Printer,
                onSelect: () => onPreviewPrint(adj),
              },
              {
                id: "pdf",
                label: downloadingPdf ? "Downloading..." : "Download PDF",
                icon: Download,
                disabled: downloadingPdf,
                onSelect: () => onDownloadPdf(adj),
              },
              ...(canMutate && isDraft
                ? [
                    {
                      id: "submit",
                      label: "Submit for Approval",
                      icon: Send,
                      disabled: submitting,
                      onSelect: () => onSubmitDraft(adj),
                    },
                    {
                      id: "cancel",
                      label: "Cancel Draft",
                      icon: Ban,
                      tone: "danger" as const,
                      disabled: submitting,
                      onSelect: () => onCancelDraft(adj),
                    },
                  ]
                : []),
            ]}
          />
        );
      })}
    </div>
  );
}
