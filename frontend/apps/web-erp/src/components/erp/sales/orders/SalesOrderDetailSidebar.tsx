"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildSalesOrderAuditEntries,
  getSalesOrderQtyTotals,
  resolveSalesOrderBadgeTone,
} from "./salesOrderUtils";

export function SalesOrderDetailSidebar({
  order,
  subtotal,
  taxAmount,
}: {
  order: SalesOrderDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  const isCancelled = order.status === "CANCELLED";
  const totals = getSalesOrderQtyTotals(order);
  const creatorName = order.created_by_name?.trim() || "Sales Staff";
  const showApproverSignature = isCancelled
    ? Boolean(order.approver_signature)
    : order.payment_terms_type === "CREDIT" ||
      order.has_special_discount ||
      Boolean(order.approved_by || order.approver_signature);
  const hasSignatures = Boolean(
    order.creator_signature || order.approver_signature,
  );

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Order No.",
      value: order.so_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveSalesOrderBadgeTone(order.status)}>
          {formatEnumLabel(order.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Payment Terms",
      value: order.payment_terms_type,
      mono: true,
    },
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: order.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(order.approved_by_name
      ? [
          {
            label: "Approved By",
            value: order.approved_by_name,
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Grand Total"
          total={order.total_amount}
          summaryText={`${order.lines.length} line ${order.lines.length === 1 ? "item" : "items"} · ${totals.ordered} total qty`}
          subtotal={subtotal}
          discount={order.discount_amount}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Fulfillment Progress">
        {isCancelled ? (
          <div className="space-y-2">
            <ErpDetailStatStrip
              className="border-t-0 pt-0"
              items={[
                { label: "Ordered", value: totals.ordered },
                { label: "Delivered", value: totals.delivered },
                {
                  label: "Status",
                  value: <span className="text-muted">Cancelled</span>,
                },
              ]}
            />
            <p className="text-[11px] leading-relaxed text-muted">
              Order cancelled — remaining delivery fulfillment is closed.
            </p>
          </div>
        ) : (
          <ErpDetailStatStrip
            className="border-t-0 pt-0"
            items={[
              { label: "Ordered", value: totals.ordered },
              {
                label: "Delivered",
                value: (
                  <span
                    className={
                      totals.delivered > 0 ? "text-[var(--tint-ink-mint)]" : undefined
                    }
                  >
                    {totals.delivered}
                  </span>
                ),
              },
              { label: "Remaining", value: totals.remaining },
            ]}
          />
        )}
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildSalesOrderAuditEntries(order)}
          timeline={order.audit_timeline}
        />
      </ErpDetailRailSection>

      {hasSignatures ? (
        <ErpDetailRailSection>
          <ErpDocumentSignaturesCard
            variant="sheet"
            title="Signatures"
            creatorSignature={order.creator_signature}
            creatorSignedAt={order.creator_signed_at}
            showApprover={showApproverSignature}
            approverSignature={showApproverSignature ? order.approver_signature : undefined}
            approvedAt={showApproverSignature ? order.approved_at : undefined}
          />
        </ErpDetailRailSection>
      ) : null}
    </ErpDetailRail>
  );
}
