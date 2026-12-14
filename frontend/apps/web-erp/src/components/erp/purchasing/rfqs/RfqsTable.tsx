"use client";

import type { PurchaseRfqDto } from "@japra/api-contract";
import { Download, Eye, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { formatDateId, formatEnumLabel } from "@/lib/workspace/formatters";
import { resolveRfqStatusTone } from "./rfqUtils";

interface RfqsTableProps {
  rfqs: PurchaseRfqDto[];
  isFiltered?: boolean;
  downloadingPdf?: boolean;
  onPreviewPrint: (rfq: PurchaseRfqDto) => void;
  onDownloadPdf: (rfq: PurchaseRfqDto) => void;
}

export function RfqsTable({
  rfqs,
  isFiltered = false,
  downloadingPdf = false,
  onPreviewPrint,
  onDownloadPdf,
}: RfqsTableProps) {
  const router = useRouter();

  const rows: ErpDocumentTableListRow[] = rfqs.map((rfq) => {
    const actions: ErpRowActionItem[] = [
      {
        id: "view",
        label: "View & Compare",
        icon: Eye,
        onSelect: () => router.push(`/purchasing/rfqs/${rfq.id}`),
      },
      {
        id: "print",
        label: "Print / PDF",
        icon: Printer,
        onSelect: () => onPreviewPrint(rfq),
      },
      {
        id: "download-pdf",
        label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: downloadingPdf,
        onSelect: () => onDownloadPdf(rfq),
      },
    ];

    return {
      id: rfq.id,
      detailHref: `/purchasing/rfqs/${rfq.id}`,
      documentNumber: rfq.rfq_number,
      documentBadge: rfq.pr_number ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          {rfq.pr_number}
        </span>
      ) : undefined,
      documentSubtext: [rfq.branch_name, `${rfq.lines.length} item(s)`]
        .filter(Boolean)
        .join(" · "),
      partyName: rfq.title,
      partySubtext: rfq.awarded_supplier_name
        ? `Winner: ${rfq.awarded_supplier_name}`
        : rfq.submission_deadline
          ? `Deadline: ${formatDateId(rfq.submission_deadline)}`
          : "No deadline",
      middleCell: (
        <div className="flex flex-col items-start gap-0.5 font-mono text-xs">
          <span className="font-medium text-ink">
            {rfq.quoted_vendor_count} / {rfq.invited_vendor_count} quoted
          </span>
          {rfq.awarded_po_number ? (
            <span className="text-[11px] text-accent">PO: {rfq.awarded_po_number}</span>
          ) : null}
        </div>
      ),
      creatorName: rfq.created_by_name?.trim() || "Staff",
      creatorSubtext: rfq.created_at ? formatDateId(rfq.created_at) : undefined,
      totalAmount: `${rfq.quoted_vendor_count}/${rfq.invited_vendor_count}`,
      totalSubtext: rfq.awarded_po_number ?? `${rfq.lines.length} SKUs`,
      statusLabel: formatEnumLabel(rfq.status),
      statusTone: resolveRfqStatusTone(rfq.status),
      actions,
      actionsAriaLabel: `Actions for RFQ ${rfq.rfq_number}`,
      actionsTitle: "RFQ actions",
      cardActionsAriaLabel: `Quick actions for RFQ ${rfq.rfq_number}`,
      cardSubtitle: [rfq.title, rfq.branch_name].filter(Boolean).join(" · "),
      cardMeta: (
        <span className="font-mono text-[10.5px]">
          {rfq.quoted_vendor_count}/{rfq.invited_vendor_count} quotes
          {rfq.pr_number ? ` · PR ${rfq.pr_number}` : ""}
        </span>
      ),
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      emptyMessage={
        isFiltered
          ? "No RFQs match the current filter."
          : "No Requests for Quotation created yet."
      }
      documentHeader="RFQ Number"
      partyHeader="Tender Title & Winner"
      middleHeader="Vendor Quotes"
      creatorHeader="Created By"
      totalHeader="Quotes"
      showCreatorColumn
    />
  );
}
