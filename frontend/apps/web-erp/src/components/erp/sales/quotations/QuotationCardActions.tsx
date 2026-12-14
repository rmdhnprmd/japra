"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import {
  ErpDocumentCardFooter,
  ErpEmailButton,
  ErpPrintPdfButton,
  ErpWhatsappButton,
} from "@/components/erp/shared/documents/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { isQuotationShareable } from "./quotationShareUtils";

interface QuotationCardActionsProps {
  quotation: SalesQuotationDto;
  canMutate: boolean;
  submitting: boolean;
  onEditQuotation: (quotation: SalesQuotationDto) => void;
  onRejectQuotation?: (quotation: SalesQuotationDto) => void;
  onPrintQuotation: (quotation: SalesQuotationDto) => void;
  onWhatsappQuotation: (quotation: SalesQuotationDto) => void;
  onEmailQuotation: (quotation: SalesQuotationDto) => void;
  onStatusTransition: (quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") => Promise<void>;
  onConvert: (quotationId: string) => Promise<void>;
  onViewOrders: () => void;
}

export function QuotationCardActions({
  quotation: sq,
  canMutate,
  submitting,
  onEditQuotation,
  onRejectQuotation,
  onPrintQuotation,
  onWhatsappQuotation,
  onEmailQuotation,
  onStatusTransition,
  onConvert,
  onViewOrders,
}: QuotationCardActionsProps) {
  const shareable = isQuotationShareable(sq.status);
  const isDraft = sq.status === "DRAFT";
  const isConverted = sq.status === "CONVERTED" || Boolean(sq.converted_sales_order_id);

  const showMarkSent = canMutate && sq.status === "DRAFT";
  const showMarkAccepted = canMutate && sq.status === "SENT";
  const showConvert =
    canMutate && ["SENT", "ACCEPTED"].includes(sq.status) && !sq.converted_sales_order_id;

  return (
    <ErpDocumentCardFooter
      left={
        <>
          <ErpPrintPdfButton
            label={isDraft ? "Preview Draft" : "Print / PDF"}
            disabled={submitting}
            onClick={() => onPrintQuotation(sq)}
            title={
              isDraft
                ? "Preview or print with DRAFT watermark before sending"
                : "Print or save Sales Quotation as PDF"
            }
          />

          {canMutate ? (
            <>
              <ErpWhatsappButton
                disabled={submitting || !shareable}
                onClick={() => onWhatsappQuotation(sq)}
                title={
                  shareable
                    ? "Generate a signed Quotation PDF link and share via WhatsApp"
                    : "Not available for Rejected or Expired quotations"
                }
              />
              <ErpEmailButton
                disabled={submitting || !shareable}
                onClick={() => onEmailQuotation(sq)}
                title={
                  shareable
                    ? "Send the Sales Quotation with PDF attachment by email"
                    : "Not available for Rejected or Expired quotations"
                }
              />
            </>
          ) : null}
        </>
      }
      right={
        showMarkSent || showMarkAccepted || showConvert || isConverted ? (
          <>
            {showMarkSent ? (
              <>
                <ErpButton
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={() => onEditQuotation(sq)}
                  className="bg-transparent"
                >
                  Edit Draft
                </ErpButton>
                <ErpButton
                  variant="secondary"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void onStatusTransition(sq.id, "SENT")}
                  className="bg-transparent"
                >
                  Mark Sent
                </ErpButton>
              </>
            ) : null}
            {showMarkAccepted ? (
              <>
                <ErpButton
                  size="sm"
                  disabled={submitting}
                  onClick={() => void onStatusTransition(sq.id, "ACCEPTED")}
                >
                  Mark Accepted
                </ErpButton>
                {onRejectQuotation ? (
                  <ErpButton
                    variant="danger"
                    size="sm"
                    disabled={submitting}
                    onClick={() => onRejectQuotation(sq)}
                  >
                    Mark Rejected
                  </ErpButton>
                ) : null}
              </>
            ) : null}
            {showConvert ? (
              <ErpButton
                variant="cta"
                size="sm"
                disabled={submitting}
                onClick={() => void onConvert(sq.id)}
              >
                Convert to SO
              </ErpButton>
            ) : null}
            {isConverted ? (
              <ErpButton
                variant="secondary"
                size="sm"
                onClick={onViewOrders}
                className="border-line bg-transparent px-2.5 text-accent"
              >
                View SO
              </ErpButton>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
