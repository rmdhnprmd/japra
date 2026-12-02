"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpDocumentWhatsappModal } from "@/components/erp/shared/documents/ErpDocumentWhatsappModal";
import type {
  CreatePurchaseOrderWhatsappLinkPayload,
  PurchaseOrderWhatsappLinkResult,
} from "@/lib/workspace/workspaceClient";

interface PurchaseOrderWhatsappModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onGenerateLink: (
    poId: string,
    payload: CreatePurchaseOrderWhatsappLinkPayload,
  ) => Promise<PurchaseOrderWhatsappLinkResult | null>;
}

export function PurchaseOrderWhatsappModal({
  open,
  order,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onGenerateLink,
}: PurchaseOrderWhatsappModalProps) {
  return (
    <ErpDocumentWhatsappModal<PurchaseOrderWhatsappLinkResult>
      open={open}
      entityKey={order?.id ?? null}
      ariaLabel={
        order ? `Share Signed PDF PO via WhatsApp · ${order.po_number}` : "Share PO via WhatsApp"
      }
      documentNumber={order?.po_number ?? ""}
      subtitle="Include an official digitally signed PDF download link in a WhatsApp message (no paid WhatsApp API required)."
      recipientName={order?.supplier_name ?? "Supplier"}
      totalAmount={order?.total_amount ?? 0}
      initialPhone={order?.supplier_phone ?? ""}
      phoneFieldId="po-wa-phone"
      phoneLabel="Supplier WhatsApp Number"
      expiresFieldId="po-wa-expires"
      messageFieldId="po-wa-message"
      signedUrlInputId="po-wa-signed-url"
      missingPhoneMessage="Enter the supplier's WhatsApp number to open wa.me, or click 'Generate & Copy Message'."
      messagePlaceholder="Add delivery notes or confirmation instructions..."
      lastSentAt={order?.last_whatsapp_sent_at}
      lastSentTo={order?.last_whatsapp_sent_to}
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      onGenerateLink={(payload) =>
        order ? onGenerateLink(order.id, payload) : Promise.resolve(null)
      }
    />
  );
}
