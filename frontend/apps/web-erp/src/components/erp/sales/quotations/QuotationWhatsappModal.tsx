"use client";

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
      subtitle="Include an official signed PDF download link in a WhatsApp message (no paid WhatsApp API required)."
      recipientName={quotation?.customer_name ?? "Customer"}
      totalAmount={quotation?.total_amount ?? 0}
      initialPhone={quotation?.customer_phone ?? ""}
      phoneFieldId="sq-wa-phone"
      phoneLabel="Customer WhatsApp Number"
      expiresFieldId="sq-wa-expires"
      messageFieldId="sq-wa-message"
      signedUrlInputId="sq-wa-signed-url"
      missingPhoneMessage="Enter the customer's WhatsApp number to open wa.me, or click 'Generate & Copy Message'."
      messagePlaceholder="Add pricing notes or order confirmation instructions..."
      lastSentAt={quotation?.last_whatsapp_sent_at}
      lastSentTo={quotation?.last_whatsapp_sent_to}
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      onGenerateLink={(payload) =>
        quotation ? onGenerateLink(quotation.id, payload) : Promise.resolve(null)
      }
    />
  );
}
