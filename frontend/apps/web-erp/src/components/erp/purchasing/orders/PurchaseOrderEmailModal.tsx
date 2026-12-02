"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpDocumentEmailModal } from "@/components/erp/shared/documents/ErpDocumentEmailModal";
import type { SendPurchaseOrderEmailPayload } from "@/lib/workspace/workspaceClient";
import { buildMailtoShareUrl } from "../purchaseOrderShareUtils";

interface PurchaseOrderEmailModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  tenantName: string;
  submitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExited?: () => void;
  onSend: (poId: string, payload: SendPurchaseOrderEmailPayload) => Promise<boolean>;
}

export function PurchaseOrderEmailModal({
  open,
  order,
  tenantName,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onSend,
}: PurchaseOrderEmailModalProps) {
  return (
    <ErpDocumentEmailModal
      open={open}
      entityKey={order ? `${order.id}-${order.last_emailed_at ?? ""}` : null}
      ariaLabel={order ? `Email Purchase Order · ${order.po_number}` : "Email Purchase Order"}
      documentNumber={order?.po_number ?? ""}
      title="Send Purchase Order by Email"
      recipientName={order?.supplier_name ?? "Supplier"}
      totalAmount={order?.total_amount ?? 0}
      initialEmail={order?.supplier_email ?? ""}
      emailFieldId="po-email-recipient"
      emailLabel="Supplier Email"
      emailPlaceholder="purchasing@supplier.co.id"
      emailRequiredMessage="Supplier email address is required."
      messageFieldId="po-email-message"
      messagePlaceholder="Add delivery notes or confirmation instructions..."
      lastSentAt={order?.last_emailed_at}
      lastSentTo={order?.last_emailed_to}
      submitting={submitting}
      errorMessage={errorMessage}
      buildMailtoUrl={(email, customMessage) =>
        order ? buildMailtoShareUrl(email, order, tenantName, customMessage) : ""
      }
      onClose={onClose}
      onExited={onExited}
      onSend={(payload) => (order ? onSend(order.id, payload) : Promise.resolve(false))}
    />
  );
}
