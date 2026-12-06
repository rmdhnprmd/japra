"use client";

import type { SalesOrderDetailDto } from "@japra/api-contract";
import { ArrowUpRight, CreditCard, FileText } from "lucide-react";
import Link from "next/link";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
  SalesDetailNotesBlock,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  ErpDetailStatStrip,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { resolveSalesOrderBadgeTone } from "./salesOrderUtils";

function getOrderQtyTotals(order: SalesOrderDetailDto) {
  return order.lines.reduce(
    (acc, line) => ({
      ordered: acc.ordered + line.ordered_qty,
      delivered: acc.delivered + line.delivered_qty,
      remaining: acc.remaining + line.remaining_qty,
    }),
    { ordered: 0, delivered: 0, remaining: 0 },
  );
}

function buildSalesOrderAuditEntries(order: SalesOrderDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: order.created_by_name ?? "Sales Staff",
      timestamp: order.created_at,
    },
    ...(order.submitted_at
      ? [
          {
            label: "Submitted",
            actor: order.created_by_name ?? "Sales Staff",
            timestamp: order.submitted_at,
          },
        ]
      : []),
    ...(order.approved_by_name
      ? [
          {
            label: "Approved",
            actor: order.approved_by_name,
            timestamp: order.approved_at ?? order.confirmed_at,
          },
        ]
      : order.confirmed_at
        ? [
            {
              label: "Confirmed",
              actor:
                order.payment_terms_type === "CASH" && !order.has_special_discount
                  ? "Auto-Confirmed (Cash Policy)"
                  : "Auto-Confirmed",
              timestamp: order.confirmed_at,
            },
          ]
        : []),
  ];
}

export function SalesOrderDetailOverviewSection({
  order,
}: {
  order: SalesOrderDetailDto;
}) {
  const paymentTermsLabel =
    order.payment_terms_type === "CREDIT" && order.customer_payment_terms_days
      ? `CREDIT · NET ${order.customer_payment_terms_days}`
      : order.payment_terms_type;

  return (
    <section aria-label="Customer and sales order overview" className="py-7 first:pt-0">
      <SalesDetailCustomerIdentityHeader
        customerId={order.customer_id}
        customerName={order.customer_name}
        customerCode={order.customer_code}
        customerAvatarDataUrl={order.customer_avatar_data_url}
        customerLocationName={order.customer_location_name}
        documentNumber={order.so_number}
        documentNumberLabel="sales order number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={order.customer_pic_name}
          email={order.customer_email}
          phone={order.customer_phone}
        />

        <ErpDetailField icon={CreditCard} label="Payment Terms">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] font-medium tabular-nums text-ink">
                {paymentTermsLabel}
              </span>
              {order.has_special_discount ? (
                <ErpStatusBadge tone="warning" shape="pill">
                  Special Discount
                </ErpStatusBadge>
              ) : null}
            </div>
            <p className="mt-0.5 font-mono text-xs font-normal tabular-nums text-muted">
              Credit Limit: {formatIdr(order.customer_credit_limit)}
            </p>
          </div>
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={order.branch_name}
          branchCode={order.branch_code}
        />

        <ErpDetailField
          icon={FileText}
          label="Source Quotation"
          muted={!order.sales_quotation_id}
        >
          {order.sales_quotation_id ? (
            <Link
              href={`/sales/quotations/${order.sales_quotation_id}`}
              className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
            >
              <span>{order.quotation_number ?? "View Quotation"}</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Direct Sales Order"
          )}
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}

export function SalesOrderDetailLinesSection({
  order,
}: {
  order: SalesOrderDetailDto;
}) {
  const totals = getOrderQtyTotals(order);
  const qtySummary =
    totals.delivered > 0
      ? `${totals.delivered}/${totals.ordered} delivered`
      : `${totals.ordered} qty`;

  return (
    <ErpSplitFormSection
      title="Order Line Items"
      description="Ordered, delivered, and remaining quantities with unit pricing."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {order.lines.length} {order.lines.length === 1 ? "item" : "items"} ·{" "}
          {qtySummary}
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Ordered</th>
            <th className="px-4 py-2.5 text-right">Delivered</th>
            <th className="px-4 py-2.5 text-right">Remaining</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {order.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? line.product_id}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.ordered_qty} {line.uom_name}
            </td>
            <td
              className={
                line.delivered_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono font-medium tabular-nums text-[var(--tint-ink-mint)]"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.delivered_qty}
            </td>
            <td
              className={
                line.remaining_qty > 0
                  ? "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink"
                  : "whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted"
              }
            >
              {line.remaining_qty}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <SalesDetailNotesBlock title="Order Notes" notes={order.notes} />
    </ErpSplitFormSection>
  );
}

export function SalesOrderDetailSidebar({
  order,
  subtotal,
  taxAmount,
}: {
  order: SalesOrderDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  const totals = getOrderQtyTotals(order);
  const creatorName = order.created_by_name?.trim() || "Sales Staff";
  const showApproverSignature =
    order.payment_terms_type === "CREDIT" ||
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
