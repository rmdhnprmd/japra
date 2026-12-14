"use client";

import type { PurchaseOrderDetailDto } from "@japra/api-contract";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
  type ErpDetailStatItem,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { resolvePurchaseOrderBadgeTone } from "./purchaseOrdersWorkspaceUtils";

export function getPoQtyTotals(order: PurchaseOrderDetailDto) {
  return order.lines.reduce(
    (acc, line) => ({
      ordered: acc.ordered + line.ordered_qty,
      received: acc.received + line.received_qty,
      damaged: acc.damaged + (line.damaged_qty ?? 0),
      remaining: acc.remaining + line.remaining_qty,
    }),
    { ordered: 0, received: 0, damaged: 0, remaining: 0 },
  );
}

function buildPurchaseOrderAuditEntries(
  order: PurchaseOrderDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: order.created_by_name ?? "Staff",
      timestamp: order.created_at,
    },
    ...(order.submitted_at
      ? [
          {
            label: "Submitted",
            actor: order.created_by_name ?? "Staff",
            timestamp: order.submitted_at,
          },
        ]
      : []),
    ...(order.approved_by_name || order.approved_at
      ? [
          {
            label: "Approved",
            actor: order.approved_by_name ?? "Approver",
            timestamp: order.approved_at,
          },
        ]
      : []),
  ];
}

export function PurchaseOrderDetailSidebar({
  order,
  subtotal,
  taxAmount,
}: {
  order: PurchaseOrderDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  const totals = getPoQtyTotals(order);
  const creatorName = order.created_by_name?.trim() || "Staff";
  const hasSignaturesOrDispatch = Boolean(
    order.creator_signature ||
      order.approver_signature ||
      order.last_emailed_at ||
      order.last_whatsapp_sent_at,
  );

  const statItems: ErpDetailStatItem[] = [
    { label: "Ordered", value: totals.ordered },
    {
      label: "Received",
      value: (
        <span
          className={
            totals.received > 0 ? "text-[var(--tint-ink-mint)]" : undefined
          }
        >
          {totals.received}
        </span>
      ),
    },
    ...(totals.damaged > 0
      ? [
          {
            label: "Damaged",
            value: (
              <span className="text-amber-600 dark:text-amber-400">
                {totals.damaged}
              </span>
            ),
          },
        ]
      : []),
    { label: "Remaining", value: totals.remaining },
  ];

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "PO No.",
      value: order.po_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolvePurchaseOrderBadgeTone(order.status)}>
          {formatEnumLabel(order.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Expected Delivery",
      value: order.expected_delivery_date ?? "Not specified",
      mono: Boolean(order.expected_delivery_date),
      tone: order.expected_delivery_date ? "default" : "muted",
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
          tax={taxAmount}
          taxLabel="Tax (PPN)"
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Receiving Progress">
        <ErpDetailStatStrip className="border-t-0 pt-0" items={statItems} />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildPurchaseOrderAuditEntries(order)}
          timeline={order.audit_timeline}
        />
      </ErpDetailRailSection>

      {hasSignaturesOrDispatch ? (
        <ErpDetailRailSection>
          <ErpDocumentSignaturesCard
            variant="sheet"
            title="Signatures & Dispatch"
            creatorSignature={order.creator_signature}
            creatorSignedAt={order.creator_signed_at}
            showApprover
            approverSignature={order.approver_signature}
            approvedAt={order.approved_at}
            lastEmailedAt={order.last_emailed_at}
            lastWhatsappSentAt={order.last_whatsapp_sent_at}
          />
        </ErpDetailRailSection>
      ) : null}
    </ErpDetailRail>
  );
}
