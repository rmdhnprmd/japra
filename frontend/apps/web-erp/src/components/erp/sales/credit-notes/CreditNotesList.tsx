"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { CreditNoteSortKey } from "./useCreditNotesWorkspace";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { resolveCreditNoteBadgeTone } from "./creditNoteUtils";
import {
  buildSalesDocumentPartyFields,
  buildSalesTableSortConfig,
  computeSalesCardAmounts,
  formatSalesBreakdownLabel,
  summarizeSalesLines,
} from "../shared/salesDocumentUtils";
import { buildCreditNoteRowActions } from "./buildCreditNoteRowActions";
import { formatSalesCustomerCardTitle } from "../shared/SalesCustomerPartyMeta";

interface CreditNotesListProps {
  notes: CreditNoteDto[];
  isFiltered?: boolean;
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
  downloadingCnId?: string | null;
  onPreviewPrint: (cn: CreditNoteDto) => void;
  onDownloadPdf: (cn: CreditNoteDto) => void;
  onEditCn: (cn: CreditNoteDto) => void;
  onSubmitCn: (cnId: string) => Promise<void>;
  onCancelCn: (cn: CreditNoteDto) => void;
  onPostReversal: (cnId: string) => Promise<void>;
  sort?: Omit<ErpDocumentTableSortConfig<CreditNoteSortKey>, "columns">;
}

export function CreditNotesList({
  notes,
  isFiltered = false,
  canCreate,
  canPost,
  submitting,
  downloadingCnId = null,
  onPreviewPrint,
  onDownloadPdf,
  onEditCn,
  onSubmitCn,
  onCancelCn,
  onPostReversal,
  sort,
}: CreditNotesListProps) {
  const rows: ErpDocumentTableListRow[] = notes.map((cn) => {
    const subtotal = cn.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
    const { taxAmount } = computeSalesCardAmounts(cn.total_amount, subtotal);
    const { itemLabel, totalQty } = summarizeSalesLines(cn.lines, (line) => line.qty);
    const needsPhysicalReceipt = cn.lines.some(
      (line) =>
        line.return_condition === "AVAILABLE" ||
        line.return_condition === "DAMAGED_QUARANTINE",
    );
    const isTerminalWithoutReturn =
      !cn.return_received_at &&
      (cn.status === "CANCELLED" || cn.status === "REJECTED");
    const returnCardSuffix = cn.return_received_at
      ? " · Return Received"
      : isTerminalWithoutReturn
        ? ""
        : !needsPhysicalReceipt
          ? " · Return Not Required"
          : " · Return Pending";

    return {
      id: cn.id,
      detailHref: `/sales/credit-notes/${cn.id}`,
      documentNumber: cn.cn_number,
      documentSubtext: cn.invoice_number ? `Invoice: ${cn.invoice_number}` : undefined,
      documentSubtextMono: true,
      ...buildSalesDocumentPartyFields(cn),
      middleCell: isTerminalWithoutReturn ? (
        <span className="font-mono text-xs text-muted">—</span>
      ) : !needsPhysicalReceipt && !cn.return_received_at ? (
        <ErpStatusBadge
          tone="neutral"
          shape="rounded"
          className="whitespace-nowrap border-transparent px-1.5 font-normal text-muted"
        >
          Not Required
        </ErpStatusBadge>
      ) : (
        <ErpStatusBadge
          tone={cn.return_received_at ? "mint" : "neutral"}
          shape="rounded"
          className="whitespace-nowrap border-transparent px-1.5 font-normal"
        >
          {cn.return_received_at ? "Received" : "Pending"}
        </ErpStatusBadge>
      ),
      totalAmount: formatIdr(cn.total_amount),
      statusLabel: formatEnumLabel(cn.status),
      statusTone: resolveCreditNoteBadgeTone(cn.status),
      actions: buildCreditNoteRowActions({
        creditNote: cn,
        canCreate,
        canPost,
        submitting,
        isDownloading: downloadingCnId === cn.id,
        onPreviewPrint,
        onDownloadPdf,
        onEditCn,
        onSubmitCn,
        onCancelCn,
        onPostReversal,
      }),
      actionsAriaLabel: `Actions for Credit Note ${cn.cn_number}`,
      actionsTitle: "Credit note actions",
      cardActionsAriaLabel: `Quick actions for Credit Note ${cn.cn_number}`,
      cardSubtitle: formatSalesCustomerCardTitle({
        customerName: cn.customer_name,
        customerLocationName: cn.customer_location_name,
        customerPicName: cn.customer_pic_name,
        branchName: cn.branch_name,
        extraParts: [cn.invoice_number ? `Invoice: ${cn.invoice_number}` : null],
      }),
      cardMeta:
        [
          cn.approved_by_name ? `Approved by ${cn.approved_by_name}` : null,
          cn.reason ? `Reason: ${cn.reason}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
      cardBreakdown: formatSalesBreakdownLabel(subtotal, taxAmount),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · Qty {totalQty}
          {returnCardSuffix}
        </span>
      ),
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={buildSalesTableSortConfig(sort, "return")}
      emptyMessage={
        isFiltered ? "No Credit Notes match the current filter." : "No Credit Notes found."
      }
      documentHeader="Credit Note"
      partyHeader="Customer"
      middleHeader="Return"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
