"use client";

import type { SalesOrderDto, SalesOrderStatus } from "@japra/api-contract";
import {
  ErpDocumentCard,
  ErpDocumentCardLineRow,
} from "@/components/erp/shared/ErpDocumentCard";
import { ErpDocumentCardFooter } from "@/components/erp/shared/ErpDocumentCardActions";
import { ErpButton } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { computeSalesCardAmounts, formatSalesBreakdownLabel } from "./salesDocumentUtils";

interface SalesOrdersListProps {
  orders: SalesOrderDto[];
  isFiltered?: boolean;
  canMutate: boolean;
  submitting: boolean;
  overridePendingSoId: string | null;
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
        const canSubmitDraft = canMutate && so.status === "DRAFT";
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

        return (
          <ErpDocumentCard
            key={so.id}
            documentNumber={so.so_number}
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
            footer={
              canSubmitDraft ? (
                <ErpDocumentCardFooter
                  right={
                    <>
                      {overridePendingSoId === so.id ? (
                        <ErpButton
                          variant="warning"
                          size="sm"
                          disabled={submitting}
                          onClick={() => void onSubmitOrder(so.id, true)}
                        >
                          Escalate Credit Override
                        </ErpButton>
                      ) : null}
                      <ErpButton
                        size="sm"
                        disabled={submitting}
                        onClick={() => void onSubmitOrder(so.id, false)}
                        className="px-3.5"
                      >
                        Submit Order
                      </ErpButton>
                    </>
                  }
                />
              ) : null
            }
          >
            {so.lines.map((line) => (
              <ErpDocumentCardLineRow
                key={line.id}
                sku={line.sku}
                name={line.product_name}
                metrics={`Ordered: ${line.ordered_qty} ${line.uom_name} · Delivered: ${line.delivered_qty} · ${formatIdr(line.unit_price)}/unit · Total: ${formatIdr(line.line_total)}`}
              />
            ))}
          </ErpDocumentCard>
        );
      })}
    </div>
  );
}
