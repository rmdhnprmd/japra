"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import {
  ErpDocumentTableList,
  type ErpDocumentTableListRow,
  type ErpDocumentTableSortConfig,
} from "@/components/erp/shared/documents/ErpDocumentTableList";
import type { QuotationSortKey } from "./useQuotationsWorkspace";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatDateTimeId, formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesDocumentPartyFields,
  buildSalesTableSortConfig,
  computeSalesCardAmounts,
  formatSalesBreakdownLabel,
  summarizeSalesLines,
} from "../shared/salesDocumentUtils";
import { buildQuotationRowActions } from "./buildQuotationRowActions";
import { resolveQuotationDisplayStatus } from "./quotationsWorkspaceUtils";
import { formatSalesCustomerCardTitle } from "../shared/SalesCustomerPartyMeta";

interface QuotationsListProps {
  quotations: SalesQuotationDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
  downloadingId: string | null;
  onEditQuotation: (quotation: SalesQuotationDto) => void;
  onCancelQuotation: (quotation: SalesQuotationDto) => void;
  onRejectQuotation: (quotation: SalesQuotationDto) => void;
  onPrintQuotation: (quotation: SalesQuotationDto) => void;
  onDownloadPdf: (quotation: SalesQuotationDto) => void;
  onWhatsappQuotation: (quotation: SalesQuotationDto) => void;
  onEmailQuotation: (quotation: SalesQuotationDto) => void;
  onStatusTransition: (quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") => Promise<void>;
  onConvert: (quotationId: string) => Promise<void>;
  onViewOrders: () => void;
  sort?: Omit<ErpDocumentTableSortConfig<QuotationSortKey>, "columns">;
}

const QUOTATION_TONE_OVERRIDES = {
  ACCEPTED: "mint",
  CONVERTED: "mint",
  DRAFT: "neutral",
  EXPIRED: "neutral",
} as const;

export function QuotationsList({
  quotations,
  isFiltered = false,
  canMutate,
  submitting,
  downloadingId,
  onEditQuotation,
  onCancelQuotation,
  onRejectQuotation,
  onPrintQuotation,
  onDownloadPdf,
  onWhatsappQuotation,
  onEmailQuotation,
  onStatusTransition,
  onConvert,
  onViewOrders,
  sort,
}: QuotationsListProps) {
  const rows: ErpDocumentTableListRow[] = quotations.map((sq) => {
    const grossSubtotal = sq.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
    const discountTotal = sq.lines.reduce((sum, line) => sum + line.discount_amount, 0);
    const { taxAmount } = computeSalesCardAmounts(sq.total_amount, grossSubtotal, discountTotal);
    const { itemLabel, totalQty } = summarizeSalesLines(sq.lines, (line) => line.qty);
    const displayStatus = resolveQuotationDisplayStatus(sq);

    return {
      id: sq.id,
      detailHref: `/sales/quotations/${sq.id}`,
      documentNumber: sq.quotation_number,
      documentSubtext: sq.branch_name,
      middleCell: <span className="font-mono text-muted">{sq.valid_until ?? "—"}</span>,
      ...buildSalesDocumentPartyFields(sq),
      totalAmount: formatIdr(sq.total_amount),
      statusLabel: formatEnumLabel(displayStatus),
      statusTone: resolveErpStatusTone(displayStatus, QUOTATION_TONE_OVERRIDES),
      actions: buildQuotationRowActions({
        quotation: sq,
        canMutate,
        submitting,
        isDownloading: downloadingId === sq.id,
        onEditQuotation,
        onCancelQuotation,
        onRejectQuotation,
        onPrintQuotation,
        onDownloadPdf,
        onWhatsappQuotation,
        onEmailQuotation,
        onStatusTransition,
        onConvert,
        onViewOrders,
      }),
      actionsAriaLabel: `Actions for Quotation ${sq.quotation_number}`,
      actionsTitle: "Quotation actions",
      cardActionsAriaLabel: `Quick actions for Quotation ${sq.quotation_number}`,
      cardSubtitle: formatSalesCustomerCardTitle({
        customerName: sq.customer_name,
        customerLocationName: sq.customer_location_name,
        customerPicName: sq.customer_pic_name,
        branchName: sq.branch_name,
      }),
      cardMeta: (
        <>
          Valid until {sq.valid_until ?? "—"}
          {sq.last_emailed_at
            ? ` · Emailed ${formatDateTimeId(sq.last_emailed_at)}${sq.last_emailed_to ? ` to ${sq.last_emailed_to}` : ""}`
            : ""}
          {sq.last_whatsapp_sent_at
            ? ` · WA sent ${formatDateTimeId(sq.last_whatsapp_sent_at)}${sq.last_whatsapp_sent_to ? ` to ${sq.last_whatsapp_sent_to}` : ""}`
            : ""}
        </>
      ),
      cardBreakdown: formatSalesBreakdownLabel(grossSubtotal, taxAmount, discountTotal),
      cardSummarySlot: (
        <span className="font-mono text-[11px]">
          {itemLabel} · Qty {totalQty}
          {sq.converted_sales_order_id ? " · Converted to SO" : ""}
        </span>
      ),
    };
  });

  return (
    <ErpDocumentTableList
      rows={rows}
      sort={buildSalesTableSortConfig(sort, "valid_until")}
      emptyMessage={
        isFiltered
          ? "No Sales Quotations match the current filter."
          : "No Sales Quotations yet."
      }
      documentHeader="Quotation"
      partyHeader="Customer"
      middleHeader="Valid Until"
      showPartyAvatar
      showCreatorColumn
    />
  );
}
