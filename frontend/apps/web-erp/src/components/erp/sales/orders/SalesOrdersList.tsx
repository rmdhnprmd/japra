"use client";

import type { SalesOrderDto, SalesOrderStatus } from "@japra/api-contract";
import Link from "next/link";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "../shared/salesDocumentUtils";
import { buildSalesOrderRowActions } from "./buildSalesOrderRowActions";

interface SalesOrdersListProps {
  orders: SalesOrderDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
  overridePendingSoId: string | null;
  onEditOrder: (order: SalesOrderDto) => void;
  onSubmitOrder: (soId: string, escalateOverride?: boolean) => Promise<void>;
}

function getSalesOrderBadgeTone(status: SalesOrderStatus): ErpStatusBadgeTone {
  if (status === "CANCELLED") return "danger";
  if (status === "CONFIRMED" || status === "DELIVERED" || status === "PAID") return "mint";
  if (status === "PARTIALLY_DELIVERED" || status === "PARTIALLY_PAID") return "sky";
  if (status === "PENDING_APPROVAL") return "warning";
  return "neutral";
}

export function SalesOrdersList({
  orders,
  isFiltered = false,
  canMutate,
  submitting,
  overridePendingSoId,
  onEditOrder,
  onSubmitOrder,
}: SalesOrdersListProps) {
  if (orders.length === 0) {
    return (
      <ErpStatusBox
        message={
          isFiltered ? "No Sales Orders match the current filter." : "No Sales Orders found."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((so) => {
        const badgeTone = getSalesOrderBadgeTone(so.status);
        const grossSubtotal = so.lines.reduce(
          (sum, line) => sum + line.ordered_qty * line.unit_price,
          0,
        );
        const { taxAmount } = computeSalesCardAmounts(
          so.total_amount,
          grossSubtotal,
          so.discount_amount,
        );
        const breakdown = formatSalesBreakdownLabel(
          grossSubtotal,
          taxAmount,
          so.discount_amount,
        );
        const totalOrderedQty = so.lines.reduce((sum, l) => sum + l.ordered_qty, 0);
        const totalDeliveredQty = so.lines.reduce((sum, l) => sum + l.delivered_qty, 0);
        const itemLabel = so.lines.length === 1 ? "1 item" : `${so.lines.length} items`;
        const detailHref = `/sales/orders/${so.id}`;

        const quickActions = buildSalesOrderRowActions({
          order: so,
          canMutate,
          submitting,
          overridePendingSoId,
          onEditOrder,
          onSubmitOrder,
        });

        return (
          <ErpDocumentCard
            key={so.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {so.so_number}
              </Link>
            }
            badges={<ErpStatusBadge tone={badgeTone}>{formatEnumLabel(so.status)}</ErpStatusBadge>}
            subtitle={
              <>
                {so.customer_name ?? "Customer"}
                {so.branch_name ? ` · ${so.branch_name}` : ""}
                {` · ${so.payment_terms_type}`}
                {so.has_special_discount ? " · Special Discount" : ""}
              </>
            }
            meta={
              <>
                Created {formatDateTimeId(so.created_at)} by {so.created_by_name ?? "Staff"}
                {so.approved_by_name ? ` · Approved by ${so.approved_by_name}` : ""}
              </>
            }
            totalAmount={formatIdr(so.total_amount)}
            breakdown={breakdown}
            summarySlot={
              <span className="font-mono text-[11px]">
                {itemLabel} · Qty {totalOrderedQty}
                {totalDeliveredQty > 0
                  ? ` · Delivered ${totalDeliveredQty}/${totalOrderedQty}`
                  : ""}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Quick actions for SO ${so.so_number}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
    </div>
  );
}
