"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { QuotationCardActions } from "./QuotationCardActions";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "./salesDocumentUtils";

interface QuotationsListProps {
  quotations: SalesQuotationDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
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

        return (
          <ErpDocumentCard
            key={sq.id}
            documentNumber={sq.quotation_number}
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
            footer={
              <QuotationCardActions
                quotation={sq}
                canMutate={canMutate}
                submitting={submitting}
                onPrintQuotation={onPrintQuotation}
                onWhatsappQuotation={onWhatsappQuotation}
                onEmailQuotation={onEmailQuotation}
                onStatusTransition={onStatusTransition}
                onConvert={onConvert}
                onViewOrders={onViewOrders}
              />
            }
          >
            {sq.lines.map((line) => (
              <ErpDocumentCardLineRow
                key={line.id}
                sku={line.sku}
                name={line.product_name}
                metrics={`Qty: ${line.qty} ${line.uom_name} · ${formatIdr(line.unit_price)}/unit · Total: ${formatIdr(line.line_total)}`}
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
