"use client";

import type { PurchaseOrderDetailDto } from "@japra/api-contract";
import { Package } from "lucide-react";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import { ErpDocumentNotesCallout } from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export function buildPurchaseOrderMetaItems(order: PurchaseOrderDetailDto | null): ErpDocumentMetaItem[] {
  if (!order) return [];
  return [
    {
      label: "Supplier",
      value: order.supplier_name ?? "—",
      subvalue: order.supplier_code ? `Code: ${order.supplier_code}` : undefined,
    },
    {
      label: "Branch",
      value: order.branch_name ?? "—",
      subvalue: order.branch_code ? `Code: ${order.branch_code}` : undefined,
    },
    {
      label: "Expected Delivery",
      value: order.expected_delivery_date ?? "Not specified",
      subvalue: order.supplier_payment_terms_days
        ? `Terms: Net ${order.supplier_payment_terms_days} days`
        : undefined,
      mono: Boolean(order.expected_delivery_date),
    },
    {
      label: "Audit Trail",
      value: order.created_by_name ?? "Staff",
      subvalue: order.approved_by_name
        ? `Approved by ${order.approved_by_name}`
        : `Created ${formatDateTimeId(order.created_at)}`,
    },
  ];
}

function buildPurchaseOrderAuditEntries(order: PurchaseOrderDetailDto): ErpDocumentAuditEntry[] {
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
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        subtotal={subtotal}
        tax={taxAmount}
        total={order.total_amount}
      />

      <ErpDocumentAuditCard
        entries={buildPurchaseOrderAuditEntries(order)}
        timeline={order.audit_timeline}
      />

      <ErpDocumentSignaturesCard
        title="Signatures & Dispatch"
        creatorSignature={order.creator_signature}
        creatorSignedAt={order.creator_signed_at}
        showApprover
        approverSignature={order.approver_signature}
        approvedAt={order.approved_at}
        lastEmailedAt={order.last_emailed_at}
        lastWhatsappSentAt={order.last_whatsapp_sent_at}
      />
    </>
  );
}

export function PurchaseOrderDetailLinesCard({ order }: { order: PurchaseOrderDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={Package}
        title={`Line Items (${order.lines.length})`}
        description="Ordered, received, damaged, and remaining quantities per SKU."
        headerBorder={false}
      >
        <div className="mt-3">
          <ErpTableShell
            head={
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Ordered</th>
                <th className="px-4 py-2.5 text-right">Received</th>
                <th className="px-4 py-2.5 text-right">Remaining</th>
                <th className="px-4 py-2.5 text-right">Unit Price</th>
                <th className="px-4 py-2.5 text-right">Line Total</th>
              </tr>
            }
          >
            {order.lines.map((line) => (
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{line.product_name ?? "Product"}</p>
                  {line.sku ? (
                    <p className="font-mono text-[10.5px] text-accent">{line.sku}</p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.ordered_qty} {line.uom_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.received_qty}
                  {(line.damaged_qty ?? 0) > 0 ? (
                    <span className="ml-1 text-[10px] text-amber-600 dark:text-amber-400">
                      ({line.damaged_qty} dmg)
                    </span>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {line.remaining_qty}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </div>
      </ErpFormSectionCard>

      <ErpDocumentNotesCallout notes={order.notes} />
    </>
  );
}
