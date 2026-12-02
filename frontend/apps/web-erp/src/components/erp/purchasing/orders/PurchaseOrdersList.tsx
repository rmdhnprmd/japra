"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { PenLine } from "lucide-react";
import Link from "next/link";
import {
  computeDocumentCardAmounts,
  formatDocumentBreakdownLabel,
} from "@/components/erp/shared/documents/documentAmountUtils";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { buildPurchaseOrderRowActions } from "./buildPurchaseOrderRowActions";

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
        const { taxAmount } = computeDocumentCardAmounts(po.total_amount, subtotal);
        const breakdown = formatDocumentBreakdownLabel(subtotal, taxAmount) ?? undefined;
        const isCancelled = po.status === "CANCELLED";

        const totalOrderedQty = po.lines.reduce((sum, l) => sum + l.ordered_qty, 0);
        const totalReceivedQty = po.lines.reduce((sum, l) => sum + l.received_qty, 0);
        const itemLabel = po.lines.length === 1 ? "1 item" : `${po.lines.length} items`;

        const quickActions = buildPurchaseOrderRowActions({
          order: po,
          canSubmit,
          submitting,
          onEditPo,
          onCancelPo,
          onPrintPo,
          onWhatsappPo,
          onEmailPo,
          onSubmitPo,
        });

        const detailHref = `/purchasing/orders/${po.id}`;

        return (
          <ErpDocumentCard
            key={po.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {po.po_number}
              </Link>
            }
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
                {po.expected_delivery_date ? ` · ETA ${po.expected_delivery_date}` : ""}
                {po.approved_by_name ? ` · Approved by ${po.approved_by_name}` : ""}
              </>
            }
            totalAmount={formatIdr(po.total_amount)}
            breakdown={breakdown}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · Qty {totalOrderedQty}
                {totalReceivedQty > 0 ? ` · Received ${totalReceivedQty}/${totalOrderedQty}` : ""}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for PO ${po.po_number}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
    </div>
  );
}
