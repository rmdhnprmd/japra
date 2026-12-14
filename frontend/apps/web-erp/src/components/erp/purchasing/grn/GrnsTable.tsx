"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { Download, Printer, Receipt, RotateCcw } from "lucide-react";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export type GrnSortKey = "number" | "supplier" | "receiver" | "total" | "status";

interface GrnsTableProps {
  grns: GoodsReceivedNoteDto[];
  isFiltered?: boolean;
  canMutate?: boolean;
  canCreateBill?: boolean;
  submitting?: boolean;
  downloadingPdf?: boolean;
  onPrintGrn?: (grn: GoodsReceivedNoteDto) => void;
  onDownloadPdfGrn?: (grn: GoodsReceivedNoteDto) => void;
  onCreateBillGrn?: (grn: GoodsReceivedNoteDto) => void;
  onReverseGrn?: (grn: GoodsReceivedNoteDto) => void;
  sort?: Omit<ErpDocumentTableSortConfig<GrnSortKey>, "columns">;
}

export function GrnsTable({
  grns,
  isFiltered = false,
  canMutate = false,
  canCreateBill = false,
  submitting = false,
  downloadingPdf = false,
  onPrintGrn,
  onDownloadPdfGrn,
  onCreateBillGrn,
  onReverseGrn,
  sort,
}: GrnsTableProps) {
  const rows: ErpDocumentTableListRow[] = grns.map((grn) => {
    const isReversed = grn.status === "REVERSED";
    const totalReceived = grn.lines.reduce((sum, l) => sum + l.received_qty, 0);
    const totalDamaged = grn.lines.reduce((sum, l) => sum + l.damaged_qty, 0);
    const totalValue = grn.lines.reduce((sum, l) => sum + l.line_total, 0);
    const itemLabel = grn.lines.length === 1 ? "1 item" : `${grn.lines.length} items`;

    const partyName = grn.supplier_name?.trim() || "Supplier";
    const receiverName = grn.received_by_name?.trim() || "Warehouse";
    const receivedAtLabel = grn.received_at ? formatDateTimeId(grn.received_at) : null;
    const deliveryRef = grn.vendor_delivery_no?.trim() || null;

    const actions: ErpRowActionItem[] = [];
    if (onPrintGrn) {
      actions.push({
        id: "print",
        label: "Print / PDF",
        icon: Printer,
        disabled: submitting,
        onSelect: () => onPrintGrn(grn),
      });
    }
    if (onDownloadPdfGrn) {
      actions.push({
        id: "download-pdf",
        label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
        icon: Download,
        disabled: submitting || downloadingPdf,
        onSelect: () => onDownloadPdfGrn(grn),
      });
    }
    if (canCreateBill && grn.status === "POSTED" && onCreateBillGrn) {
      actions.push({
        id: "create-bill",
        label: "Create Supplier Bill",
        icon: Receipt,
        tone: "accent",
        disabled: submitting,
        onSelect: () => onCreateBillGrn(grn),
      });
    }
    if (canMutate && grn.status === "POSTED" && onReverseGrn) {
      actions.push({
        id: "reverse",
        label: "Reverse GRN",
        icon: RotateCcw,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onReverseGrn(grn),
      });
    }

    const cardMetaParts = [
      grn.po_number ? `PO ${grn.po_number}` : null,
      deliveryRef ? `Surat Jalan: ${deliveryRef}` : null,
    ].filter(Boolean);

    const cardMeta =
      cardMetaParts.length > 0 || isReversed ? (
        <>
          {cardMetaParts.length > 0 ? <span>{cardMetaParts.join(" · ")}</span> : null}
          {isReversed ? (
            <span className={cardMetaParts.length > 0 ? "mt-1 block text-danger-ink" : "block text-danger-ink"}>
              Reversed by {grn.reversed_by_name ?? "Staff"} on{" "}
              {formatDateTimeId(grn.reversed_at ?? null)}
              {grn.reversal_reason ? ` — ${grn.reversal_reason}` : ""}
            </span>
          ) : null}
        </>
      ) : null;

    return {
      id: grn.id,
      detailHref: `/purchasing/grn/${grn.id}`,
      documentNumber: grn.grn_number,
      documentBadge: grn.po_number ? (
        <span className="rounded-md border border-line bg-bg/80 px-1.5 py-0.5 font-mono text-[10px] text-muted">
          PO {grn.po_number}
        </span>
      ) : undefined,
      documentSubtext: grn.branch_name ?? undefined,
      partyName,
      partyAvatarSrc: grn.supplier_avatar_data_url ?? null,
      partySubtext: deliveryRef ? `Surat Jalan: ${deliveryRef}` : undefined,
      partySubtextMono: Boolean(deliveryRef),
      middleCell: (
        <div className="font-mono">
          <p className="text-ink">
            {itemLabel} · {totalReceived} received
          </p>
          {totalDamaged > 0 ? (
            <p className="mt-0.5 text-[10.5px] text-danger-ink">{totalDamaged} damaged</p>
          ) : isReversed && grn.reversal_reason ? (
            <p className="mt-0.5 line-clamp-1 font-sans text-[10.5px] text-danger-ink">
              {grn.reversal_reason}
            </p>
          ) : null}
        </div>
      ),
      creatorName: receiverName,
      creatorTitle: [receiverName, receivedAtLabel].filter(Boolean).join(" · "),
      creatorAvatarSrc: null,
      creatorSubtext: receivedAtLabel ?? undefined,
      totalAmount: formatIdr(totalValue),
      statusLabel: formatEnumLabel(grn.status),
      statusTone: isReversed ? "danger" : "mint",
      actions,
      actionsAriaLabel: `Actions for GRN ${grn.grn_number}`,
      actionsTitle: "GRN actions",
      cardActionsAriaLabel: `Quick actions for GRN ${grn.grn_number}`,
      cardSubtitle: `${partyName}${grn.branch_name ? ` · ${grn.branch_name}` : ""}`,
      cardMeta,
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · {totalReceived} received
          {totalDamaged > 0 ? ` · ${totalDamaged} damaged` : ""}
        </span>
      ),
    };
  });

  const sortConfig: ErpDocumentTableSortConfig<GrnSortKey> | undefined = sort
    ? {
        ...sort,
        columns: {
          document: "number",
          party: "supplier",
          creator: "receiver",
          total: "total",
          status: "status",
        },
      }
    : undefined;

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={sortConfig}
      emptyMessage={
        isFiltered
          ? "No Goods Received Notes match the current filter."
          : "No Goods Received Notes recorded yet."
      }
      documentHeader="GRN"
      partyHeader="Supplier"
      middleHeader="Items / Received"
      creatorHeader="Received By"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
