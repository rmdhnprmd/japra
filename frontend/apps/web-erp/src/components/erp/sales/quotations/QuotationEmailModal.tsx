"use client";

import type { RefObject } from "react";
import type { SalesQuotationDto } from "@japra/api-contract";
import { ErpDocumentEmailModal } from "@/components/erp/shared/documents/ErpDocumentEmailModal";
import type { SendSalesQuotationEmailPayload } from "@/lib/workspace/workspaceClient";
import { buildQuotationMailtoShareUrl } from "./quotationShareUtils";

interface QuotationEmailModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  tenantName: string;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onSend: (
    quotationId: string,
    payload: SendSalesQuotationEmailPayload,
  ) => Promise<boolean>;
}

export function QuotationEmailModal({
  open,
  quotation,
  tenantName,
  submitting,
  errorMessage,
  onClose,
  onExited,
  returnFocusRef,
  onSend,
}: QuotationEmailModalProps) {
  return (
    <ErpDocumentEmailModal
      open={open}
      entityKey={
        quotation ? `${quotation.id}-${quotation.last_emailed_at ?? ""}` : null
      }
      ariaLabel={
        quotation
          ? `Email Sales Quotation · ${quotation.quotation_number}`
          : "Email Sales Quotation"
      }
      documentNumber={quotation?.quotation_number ?? ""}
      title="Send Quotation by Email"
      subtitle="Attaches the official PDF and records delivery in the audit trail."
      recipientName={quotation?.customer_name ?? "Customer"}
      recipientLabel="Customer"
      recipientAvatarUrl={quotation?.customer_avatar_data_url}
      totalAmount={quotation?.total_amount ?? 0}
      amountLabel="Quotation Value"
      initialEmail={quotation?.customer_email ?? ""}
      emailFieldId="sq-email-recipient"
      emailLabel="Customer Email"
      emailPlaceholder="procurement@customer.co.id"
      emailRequiredMessage="Customer email address is required."
      messageFieldId="sq-email-message"
      messagePlaceholder="Add pricing notes, promo validity, or order instructions..."
      lastSentAt={quotation?.last_emailed_at}
      lastSentTo={quotation?.last_emailed_to}
      submitting={submitting}
      errorMessage={errorMessage}
      buildMailtoUrl={(email, customMessage) =>
        quotation
          ? buildQuotationMailtoShareUrl(email, quotation, tenantName, customMessage)
          : ""
      }
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
      onSend={(payload) =>
        quotation ? onSend(quotation.id, payload) : Promise.resolve(false)
      }
    />
  );
}
