"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "../shared/salesDocumentUtils";
import { buildQuotationRowActions } from "./buildQuotationRowActions";

interface QuotationsListProps {
  quotations: SalesQuotationDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
  onEditQuotation: (quotation: SalesQuotationDto) => void;
  onPrintQuotation: (quotation: SalesQuotationDto) => void;
  onWhatsappQuotation: (quotation: SalesQuotationDto) => void;
  onEmailQuotation: (quotation: SalesQuotationDto) => void;
  onStatusTransition: (quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") => Promise<void>;
  onConvert: (quotationId: string) => Promise<void>;
  onViewOrders: () => void;
}

export function QuotationsList({
  quotations,
  isFiltered = false,
  canMutate,
  submitting,
  onEditQuotation,
  onPrintQuotation,
  onWhatsappQuotation,
  onEmailQuotation,
  onStatusTransition,
  onConvert,
  onViewOrders,
}: QuotationsListProps) {
  if (quotations.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Sales Quotations match the current filter."
            : "No Sales Quotations yet."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {quotations.map((sq) => {
        const badgeTone =
          sq.status === "REJECTED"
            ? "danger"
            : sq.status === "ACCEPTED"
              ? "mint"
              : sq.status === "SENT"
                ? "sky"
                : "neutral";
        const grossSubtotal = sq.lines.reduce((sum, line) => sum + line.qty * line.unit_price, 0);
        const discountTotal = sq.lines.reduce((sum, line) => sum + line.discount_amount, 0);
        const { taxAmount } = computeSalesCardAmounts(sq.total_amount, grossSubtotal, discountTotal);
        const breakdown = formatSalesBreakdownLabel(grossSubtotal, taxAmount, discountTotal);
        const totalQty = sq.lines.reduce((sum, line) => sum + line.qty, 0);
        const itemLabel = sq.lines.length === 1 ? "1 item" : `${sq.lines.length} items`;
        const detailHref = `/sales/quotations/${sq.id}`;

        const quickActions = buildQuotationRowActions({
          quotation: sq,
          canMutate,
          submitting,
          onEditQuotation,
          onPrintQuotation,
          onWhatsappQuotation,
          onEmailQuotation,
          onStatusTransition,
          onConvert,
          onViewOrders,
        });

        return (
          <ErpDocumentCard
            key={sq.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {sq.quotation_number}
              </Link>
            }
            badges={<ErpStatusBadge tone={badgeTone}>{formatEnumLabel(sq.status)}</ErpStatusBadge>}
            subtitle={
              <>
                {sq.customer_name ?? "Customer"}
                {sq.branch_name ? ` · ${sq.branch_name}` : ""}
              </>
            }
            meta={
              <>
                Created {formatDateTimeId(sq.created_at)} by {sq.created_by_name ?? "Staff"}
                {` · Valid until ${sq.valid_until ?? "—"}`}
                {sq.last_emailed_at
                  ? ` · Emailed ${formatDateTimeId(sq.last_emailed_at)}${sq.last_emailed_to ? ` to ${sq.last_emailed_to}` : ""}`
                  : ""}
                {sq.last_whatsapp_sent_at
                  ? ` · WA sent ${formatDateTimeId(sq.last_whatsapp_sent_at)}${sq.last_whatsapp_sent_to ? ` to ${sq.last_whatsapp_sent_to}` : ""}`
                  : ""}
              </>
            }
            totalAmount={formatIdr(sq.total_amount)}
            breakdown={breakdown}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · Qty {totalQty}
                {sq.converted_sales_order_id ? " · Converted to SO" : ""}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for Quotation ${sq.quotation_number}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
    </div>
  );
}
