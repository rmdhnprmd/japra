"use client";

import type { CashBankAccountDto, SalesInvoiceDetailDto } from "@japra/api-contract";
import { CheckCircle2, Receipt, ShieldAlert } from "lucide-react";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpDocumentFinancialSummaryCard } from "@/components/erp/shared/documents/ErpDocumentFinancialSummaryCard";
import {
  ErpButton,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import { SalesInvoiceVerifyForm } from "./SalesInvoiceVerifyForm";

export function buildSalesInvoiceMetaItems(
  invoice: SalesInvoiceDetailDto | null,
): ErpDocumentMetaItem[] {
  if (!invoice) return [];
  return [
    {
      label: "Customer",
      value: invoice.customer_name ?? "—",
      subvalue: invoice.branch_name ?? undefined,
    },
    {
      label: "Linked SO",
      value: invoice.sales_order_id ? (
        <Link
          href={`/sales/orders/${invoice.sales_order_id}`}
          className="text-accent hover:underline"
        >
          {invoice.so_number ?? invoice.sales_order_id}
        </Link>
      ) : (
        "Standalone Invoice"
      ),
      mono: Boolean(invoice.sales_order_id),
    },
    {
      label: "Tax Invoice (Faktur)",
      value: invoice.tax_invoice_no ?? "—",
      subvalue: invoice.ar_payment_reference
        ? `AR Ref: ${invoice.ar_payment_reference}`
        : undefined,
      mono: true,
    },
    {
      label: "Due Date",
      value: invoice.due_date ?? "—",
      subvalue: `Created by ${invoice.created_by_name ?? "Staff"}`,
      mono: true,
    },
  ];
}

function buildSalesInvoiceAuditEntries(invoice: SalesInvoiceDetailDto): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Issued",
      actor: invoice.created_by_name ?? "Staff",
      timestamp: invoice.created_at,
    },
    ...(invoice.ar_verified_by_name || invoice.ar_verified_at
      ? [
          {
            label: "AR Verified",
            actor: invoice.ar_verified_by_name ?? "Verified",
            timestamp: invoice.ar_verified_at,
            statusHint: invoice.ar_payment_reference
              ? `Ref: ${invoice.ar_payment_reference}`
              : undefined,
          },
        ]
      : []),
  ];
}

export function SalesInvoiceDetailSidebar({
  invoice,
  subtotal,
  taxAmount,
}: {
  invoice: SalesInvoiceDetailDto;
  subtotal: number;
  taxAmount: number;
}) {
  return (
    <>
      <ErpDocumentFinancialSummaryCard
        title="AR Settlement & Totals"
        subtotal={subtotal}
        tax={taxAmount}
        total={invoice.total_amount}
        extraRows={[
          { label: "Paid Amount", amount: invoice.paid_amount, tone: "success" },
          ...(invoice.credited_amount > 0
            ? [
                {
                  label: "Credited (CN)",
                  amount: invoice.credited_amount,
                  tone: "warning" as const,
                },
              ]
            : []),
          {
            label: "Open Balance",
            amount: invoice.remaining_balance,
            tone: "emphasis",
          },
        ]}
      />
      <ErpDocumentAuditCard
        entries={buildSalesInvoiceAuditEntries(invoice)}
        timeline={invoice.audit_timeline}
      />
    </>
  );
}

interface SalesInvoiceVerifyPanelProps {
  accounts: CashBankAccountDto[];
  cashBankAccountId: string;
  payAmount: string;
  transferRef: string;
  submitting: boolean;
  onAccountChange: (value: string) => void;
  onAmountChange: (value: string) => void;
  onTransferRefChange: (value: string) => void;
  onConfirm: () => void;
  onRequestEscalation: () => void;
}

export function SalesInvoiceVerifyPanel({
  accounts,
  cashBankAccountId,
  payAmount,
  transferRef,
  submitting,
  onAccountChange,
  onAmountChange,
  onTransferRefChange,
  onConfirm,
  onRequestEscalation,
}: SalesInvoiceVerifyPanelProps) {
  return (
    <ErpFormSectionCard
      icon={CheckCircle2}
      title="Verify AR Customer Settlement"
      description="Confirm customer transfer against a Cash/Bank account, or escalate to Tenant Admin if blocked by SoD / manager limit."
    >
      <div className="mt-3 space-y-3">
        <SalesInvoiceVerifyForm
          accounts={accounts}
          cashBankAccountId={cashBankAccountId}
          payAmount={payAmount}
          transferRef={transferRef}
          submitting={submitting}
          onAccountChange={onAccountChange}
          onAmountChange={onAmountChange}
          onTransferRefChange={onTransferRefChange}
          onConfirm={onConfirm}
        />
        <div className="flex items-center justify-end border-t border-line pt-3">
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            className="gap-1.5"
            disabled={submitting}
            onClick={onRequestEscalation}
          >
            <ShieldAlert className="size-3.5" aria-hidden />
            <span>Escalate AR Verification to Tenant Admin</span>
          </ErpButton>
        </div>
      </div>
    </ErpFormSectionCard>
  );
}

export function SalesInvoiceDetailLinesCard({ invoice }: { invoice: SalesInvoiceDetailDto }) {
  return (
    <>
      <ErpFormSectionCard
        icon={Receipt}
        title={`Invoice Line Items (${invoice.lines.length})`}
        description="Billed items, quantities, unit prices, tax rates, and line totals."
        headerBorder={false}
      >
        <div className="mt-3">
          <ErpTableShell
            head={
              <tr>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Unit Price</th>
                <th className="px-4 py-2.5 text-right">Tax Rate</th>
                <th className="px-4 py-2.5 text-right">Line Total</th>
              </tr>
            }
          >
            {invoice.lines.map((line) => (
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3">
                  <div className="font-medium text-ink">
                    {line.description || line.product_name || "Item"}
                  </div>
                  {line.sku ? (
                    <div className="font-mono text-[11px] text-muted">{line.sku}</div>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.qty} {line.uom_name ?? ""}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_price)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {Math.round(line.tax_rate * 100)}%
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </div>
      </ErpFormSectionCard>

      {invoice.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{invoice.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
