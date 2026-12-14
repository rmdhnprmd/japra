"use client";

import type { RefObject } from "react";
import type { SalesQuotationDto } from "@japra/api-contract";
import { ErpDocumentWhatsappModal } from "@/components/erp/shared/documents/ErpDocumentWhatsappModal";
import type {
  CreateSalesQuotationWhatsappLinkPayload,
  SalesQuotationWhatsappLinkResult,
} from "@/lib/workspace/workspaceClient";

interface QuotationWhatsappModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onGenerateLink: (
    quotationId: string,
    payload: CreateSalesQuotationWhatsappLinkPayload,
  ) => Promise<SalesQuotationWhatsappLinkResult | null>;
}

export function QuotationWhatsappModal({
  open,
  quotation,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onGenerateLink,
}: QuotationWhatsappModalProps) {
  return (
    <ErpDocumentWhatsappModal<SalesQuotationWhatsappLinkResult>
      open={open}
      entityKey={quotation?.id ?? null}
      ariaLabel={
        quotation
          ? `Share Signed PDF Quotation via WhatsApp · ${quotation.quotation_number}`
          : "Share Quotation via WhatsApp"
      }
      documentNumber={quotation?.quotation_number ?? ""}
      title="Share Quotation via WhatsApp"
      subtitle="Generate a time-limited signed PDF link to share directly via WhatsApp."
      recipientName={quotation?.customer_name ?? "Customer"}
      recipientLabel="Customer"
      recipientAvatarUrl={quotation?.customer_avatar_data_url}
      totalAmount={quotation?.total_amount ?? 0}
      amountLabel="Quotation Value"
      initialPhone={quotation?.customer_phone ?? ""}
      phoneFieldId="sq-wa-phone"
      phoneLabel="Customer WhatsApp Number"
      expiresFieldId="sq-wa-expires"
      messageFieldId="sq-wa-message"
      signedUrlInputId="sq-wa-signed-url"
      missingPhoneMessage="Enter the customer's WhatsApp number to open WhatsApp, or use 'Copy Message'."
      messagePlaceholder="Add pricing notes or order confirmation instructions..."
      lastSentAt={quotation?.last_whatsapp_sent_at}
      lastSentTo={quotation?.last_whatsapp_sent_to}
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      onGenerateLink={(payload) =>
        quotation ? onGenerateLink(quotation.id, payload) : Promise.resolve(null)
      }
    />
  );
}
