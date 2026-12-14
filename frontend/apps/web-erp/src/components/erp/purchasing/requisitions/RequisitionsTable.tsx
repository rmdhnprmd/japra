"use client";

import type { PurchaseRequisitionDto } from "@japra/api-contract";
import { Download, Eye, Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  formatDateId,
  formatEnumLabel,
  formatIdr,
} from "@/lib/workspace/formatters";
import { resolvePrPriorityTone, resolvePrStatusTone } from "./prUtils";

interface RequisitionsTableProps {
  requisitions: PurchaseRequisitionDto[];
  isFiltered?: boolean;
  downloadingPdf?: boolean;
  onPreviewPrint: (pr: PurchaseRequisitionDto) => void;
  onDownloadPdf: (pr: PurchaseRequisitionDto) => void;
}

export function RequisitionsTable({
  requisitions,
  isFiltered = false,
  downloadingPdf = false,
  onPreviewPrint,
  onDownloadPdf,
}: RequisitionsTableProps) {
  const router = useRouter();

  const rows: ErpDocumentTableListRow[] = requisitions.map((pr) => {
    const actions: ErpRowActionItem[] = [
      {
        id: "view",
        label: "View Detail",
        icon: Eye,
        onSelect: () => router.push(`/purchasing/requisitions/${pr.id}`),
      },
      {
        id: "print",
        label: "Print / PDF",
        icon: Printer,
        onSelect: () => onPreviewPrint(pr),
      },
      {
        id: "download-pdf",
        label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: downloadingPdf,
        onSelect: () => onDownloadPdf(pr),
      },
    ];

    const linkedCount = pr.rfqs.length + pr.purchase_orders.length;

    return {
      id: pr.id,
      detailHref: `/purchasing/requisitions/${pr.id}`,
      documentNumber: pr.pr_number,
      documentBadge: pr.needed_by_date ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          Need {formatDateId(pr.needed_by_date)}
        </span>
      ) : undefined,
      documentSubtext: [pr.branch_name, `${pr.lines.length} item(s)`]
        .filter(Boolean)
        .join(" · "),
      partyName: pr.department_or_cost_center?.trim() || "General Procurement",
      partySubtext: pr.justification?.trim() || undefined,
      middleCell: (
        <div className="flex flex-col items-start gap-1">
          <ErpStatusBadge
            tone={resolvePrPriorityTone(pr.priority)}
            shape="rounded"
            className="whitespace-nowrap border-transparent px-1.5 font-normal"
          >
            {formatEnumLabel(pr.priority)}
          </ErpStatusBadge>
          <span className="font-mono text-[10.5px] text-muted">
            {pr.rfqs.length} RFQ · {pr.purchase_orders.length} PO
          </span>
        </div>
      ),
      creatorName: pr.requested_by_name?.trim() || "Staff",
      creatorAvatarSrc: pr.requested_by_avatar_data_url ?? null,
      creatorSubtext: pr.created_at ? formatDateId(pr.created_at) : undefined,
      totalAmount: formatIdr(pr.estimated_total),
      totalSubtext: linkedCount > 0 ? `${linkedCount} linked doc(s)` : undefined,
      statusLabel: formatEnumLabel(pr.status),
      statusTone: resolvePrStatusTone(pr.status),
      actions,
      actionsAriaLabel: `Actions for PR ${pr.pr_number}`,
      actionsTitle: "Requisition actions",
      cardActionsAriaLabel: `Quick actions for PR ${pr.pr_number}`,
      cardSubtitle: [
        pr.department_or_cost_center || "General",
        pr.branch_name,
        `${pr.lines.length} line(s)`,
      ]
        .filter(Boolean)
        .join(" · "),
      cardMeta: (
        <span className="font-mono text-[10.5px]">
          {formatEnumLabel(pr.priority)} · Need{" "}
          {pr.needed_by_date ? formatDateId(pr.needed_by_date) : "—"}
        </span>
      ),
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      emptyMessage={
        isFiltered
          ? "No Purchase Requisitions match the current filter."
          : "No Purchase Requisitions created yet."
      }
      documentHeader="Requisition"
      partyHeader="Dept / Purpose"
      middleHeader="Priority & Links"
      creatorHeader="Requested By"
      totalHeader="Est. Total"
      showCreatorColumn
    />
  );
}
