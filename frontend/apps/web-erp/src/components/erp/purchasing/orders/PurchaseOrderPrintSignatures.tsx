"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { PrintSignatureBox } from "@/components/erp/shared/print/ErpPrintDocumentPrimitives";
import { formatDocumentUserWithRole } from "@/components/erp/shared/print/documentBrandUtils";
import { formatDateTimeId } from "@/lib/workspace/formatters";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";

export function PurchaseOrderPrintSignatures({ order }: { order: PurchaseOrderDto }) {
  const preparedBy = formatDocumentUserWithRole(
    order.created_by_name,
    order.created_by_role_label,
    "Purchasing Staff",
  );
  const approvedBy = formatDocumentUserWithRole(
    order.approved_by_name,
    order.approved_by_role_label,
    isPurchaseOrderApproved(order.status) ? "-" : "Pending Approval",
  );

  return (
    <div className="grid gap-3.5 sm:grid-cols-2 print:break-inside-avoid print:grid-cols-2">
      <PrintSignatureBox
        title="Prepared By"
        signerName={preparedBy}
        signatureUrl={order.creator_signature}
        signatureAlt={`Signature of ${preparedBy}`}
        caption={
          order.creator_signed_at
            ? `Digitally Signed | ${formatDateTimeId(order.creator_signed_at)}`
            : "Purchasing Authorization"
        }
      />

      <PrintSignatureBox
        title="Authorized & Approved By"
        signerName={approvedBy}
        signatureUrl={order.approver_signature}
        signatureAlt={`Signature of ${approvedBy}`}
        caption={
          order.approved_at
            ? `Approved | ${formatDateTimeId(order.approved_at)}`
            : "Management Approval"
        }
      />
    </div>
  );
}
