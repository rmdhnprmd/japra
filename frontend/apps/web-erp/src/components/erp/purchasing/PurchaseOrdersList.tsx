"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { PenLine } from "lucide-react";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { PurchaseOrderCardActions } from "./PurchaseOrderCardActions";
import { isPurchaseOrderApproved } from "./purchaseOrderShareUtils";

interface PurchaseOrdersListProps {
  orders: PurchaseOrderDto[];
  isFiltered?: boolean;
  canSubmit: boolean;
  submitting: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function PurchaseOrdersList({
  orders,
  isFiltered = false,
  canSubmit,
  submitting,
  onEditPo,
  onCancelPo,
  onPrintPo,
  onWhatsappPo,
  onEmailPo,
  onSubmitPo,
}: PurchaseOrdersListProps) {
  if (orders.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered
            ? "No Purchase Orders match the current filter."
            : "No Purchase Orders found in this scope."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((po) => {
        const subtotal = po.lines.reduce(
          (sum, line) => sum + line.ordered_qty * line.unit_price,
          0,
        );
        const taxAmount = Math.max(0, Math.round((po.total_amount - subtotal) * 100) / 100);
        const isApproved = isPurchaseOrderApproved(po.status);
        const isCancelled = po.status === "CANCELLED";

        return (
          <ErpDocumentCard
            key={po.id}
            documentNumber={po.po_number}
            badges={
              <>
                <ErpStatusBadge tone={isCancelled ? "danger" : "neutral"}>
                  {formatEnumLabel(po.status)}
                </ErpStatusBadge>
                {po.creator_signature ? (
                  <ErpStatusBadge
                    tone="mint"
                    title="PO creator signature attached"
                    className="px-2 text-[9.5px] font-medium"
                  >
                    <PenLine className="size-2.5" aria-hidden />
                    Creator Signed
                  </ErpStatusBadge>
                ) : null}
                {po.approver_signature ? (
                  <ErpStatusBadge
                    tone="sky"
                    title="Approver signature attached"
                    className="px-2 text-[9.5px] font-medium"
                  >
                    <PenLine className="size-2.5" aria-hidden />
                    Approver Signed
                  </ErpStatusBadge>
                ) : null}
              </>
            }
            subtitle={`${po.supplier_name ?? "Supplier"} · ${po.branch_name ?? "Branch"}`}
            meta={
              <>
                Created {formatDateTimeId(po.created_at)} by {po.created_by_name ?? "Staff"}
                {po.approved_by_name ? ` · Approved by ${po.approved_by_name}` : ""}
                {po.last_emailed_at
                  ? ` · Emailed ${formatDateTimeId(po.last_emailed_at)}${po.last_emailed_to ? ` to ${po.last_emailed_to}` : ""}`
                  : ""}
                {po.last_whatsapp_sent_at
                  ? ` · WA sent ${formatDateTimeId(po.last_whatsapp_sent_at)}${po.last_whatsapp_sent_to ? ` to ${po.last_whatsapp_sent_to}` : ""}`
                  : ""}
              </>
            }
            totalAmount={formatIdr(po.total_amount)}
            breakdown={
              taxAmount > 0
                ? `Subtotal ${formatIdr(subtotal)} + PPN ${formatIdr(taxAmount)}`
                : undefined
            }
            footer={
              !isCancelled ? (
                <PurchaseOrderCardActions
                  po={po}
                  isApproved={isApproved}
                  canSubmit={canSubmit}
                  submitting={submitting}
                  onEditPo={onEditPo}
                  onCancelPo={onCancelPo}
                  onPrintPo={onPrintPo}
                  onWhatsappPo={onWhatsappPo}
                  onEmailPo={onEmailPo}
                  onSubmitPo={onSubmitPo}
                />
              ) : null
            }
          >
            {po.lines.map((line) => (
              <ErpDocumentCardLineRow
                key={line.id}
                sku={line.sku}
                name={line.product_name}
                metrics={`Ordered: ${line.ordered_qty} ${line.uom_name} · Received: ${line.received_qty} · ${formatIdr(line.unit_price)}/unit · Total: ${formatIdr(line.line_total)}`}
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
