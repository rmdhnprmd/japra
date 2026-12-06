"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { ArrowUpRight, FileText, Receipt, RotateCcw } from "lucide-react";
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
import {
  resolveCreditNoteBadgeTone,
  resolveReturnConditionBadgeTone,
  summarizeCreditNoteQuantities,
} from "./creditNoteUtils";

function buildCreditNoteAuditEntries(
  creditNote: CreditNoteDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: creditNote.created_by_name ?? "Sales Staff",
      timestamp: creditNote.created_at,
    },
    ...(creditNote.approved_by_name
      ? [{ label: "Approved", actor: creditNote.approved_by_name }]
      : []),
    ...(creditNote.return_received_at || creditNote.return_received_by_name
      ? [
          {
            label: "Return Received",
            actor: creditNote.return_received_by_name ?? "Warehouse",
            timestamp: creditNote.return_received_at,
          },
        ]
      : []),
    ...(creditNote.posted_at || creditNote.posted_by_name
      ? [
          {
            label: "Posted to Finance",
            actor: creditNote.posted_by_name ?? "Accountant",
            timestamp: creditNote.posted_at,
          },
        ]
      : []),
  ];
}

export function CreditNoteDetailOverviewSection({
  creditNote,
  needsPhysicalReceipt,
}: {
  creditNote: CreditNoteDetailDto;
  needsPhysicalReceipt: boolean;
}) {
  const receiptStatusBadge = needsPhysicalReceipt ? (
    <ErpStatusBadge
      tone={creditNote.return_received_at ? "mint" : "warning"}
      shape="pill"
    >
      {creditNote.return_received_at ? "Return Received" : "Awaiting Receipt"}
    </ErpStatusBadge>
  ) : null;

  return (
    <section
      aria-label="Customer and credit note overview"
      className="py-7 first:pt-0"
    >
      <SalesDetailCustomerIdentityHeader
        customerId={creditNote.customer_id}
        customerName={creditNote.customer_name}
        customerCode={creditNote.customer_code}
        customerAvatarDataUrl={creditNote.customer_avatar_data_url}
        customerLocationName={creditNote.customer_location_name}
        documentNumber={creditNote.cn_number}
        documentNumberLabel="credit note number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={creditNote.customer_pic_name}
          email={creditNote.customer_email}
          phone={creditNote.customer_phone}
        />

        <ErpDetailField icon={Receipt} label="Source Invoice">
          <Link
            href={`/sales/invoices/${creditNote.sales_invoice_id}`}
            className="inline-flex items-center gap-1 font-mono text-[13px] font-medium text-accent transition hover:underline"
          >
            <span>
              {creditNote.invoice_number ?? creditNote.sales_invoice_id}
            </span>
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={creditNote.branch_name}
          branchCode={creditNote.branch_code}
        />

        <ErpDetailField icon={RotateCcw} label="Return Handling">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              {needsPhysicalReceipt
                ? "Physical Goods Return"
                : "Price Adjustment"}
            </span>
            {receiptStatusBadge}
          </div>
        </ErpDetailField>

        <ErpDetailField
          icon={FileText}
          label="Credit Reason"
          fullWidth
          muted={!creditNote.reason?.trim()}
        >
          <p className="max-w-[70ch] text-[13.5px] leading-relaxed">
            {creditNote.reason?.trim() || "Not specified"}
          </p>
        </ErpDetailField>
      </ErpDetailFieldGrid>
    </section>
  );
}

export function CreditNoteDetailLinesSection({
  creditNote,
}: {
  creditNote: CreditNoteDetailDto;
}) {
  const qtySummary = summarizeCreditNoteQuantities(creditNote.lines);

  return (
    <ErpSplitFormSection
      title="Return Line Items"
      description="Returned products, inspection condition, quantities, and credited totals."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {creditNote.lines.length}{" "}
          {creditNote.lines.length === 1 ? "item" : "items"} ·{" "}
          {qtySummary.total} qty
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5">Condition</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {creditNote.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? line.product_id ?? "Line Adjustment"}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3">
              <ErpStatusBadge
                tone={resolveReturnConditionBadgeTone(line.return_condition)}
                shape="pill"
              >
                {formatEnumLabel(line.return_condition)}
              </ErpStatusBadge>
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.qty}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {Math.round(line.tax_rate * 100)}%
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <SalesDetailNotesBlock
        title="Credit Note Notes"
        notes={creditNote.notes}
      />
    </ErpSplitFormSection>
  );
}

export function CreditNoteDetailSidebar({
  creditNote,
  needsPhysicalReceipt,
  subtotal,
  taxAmount,
}: {
  creditNote: CreditNoteDetailDto;
  needsPhysicalReceipt: boolean;
  subtotal: number;
  taxAmount: number;
}) {
  const qtySummary = summarizeCreditNoteQuantities(creditNote.lines);
  const creatorName = creditNote.created_by_name?.trim() || "Sales Staff";

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Credit Note No.",
      value: creditNote.cn_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveCreditNoteBadgeTone(creditNote.status)}>
          {formatEnumLabel(creditNote.status)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Return Flow",
      value: needsPhysicalReceipt ? "Physical Return" : "Price Adjustment",
    },
    ...(needsPhysicalReceipt
      ? [
          {
            label: "Warehouse Receipt",
            value: creditNote.return_received_at ? "Received" : "Pending",
            tone: creditNote.return_received_at
              ? ("positive" as const)
              : ("muted" as const),
          },
        ]
      : []),
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: creditNote.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(creditNote.approved_by_name
      ? [
          {
            label: "Approved By",
            value: creditNote.approved_by_name,
          },
        ]
      : []),
    ...(creditNote.posted_by_name
      ? [
          {
            label: "Posted By",
            value: creditNote.posted_by_name,
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Credit Total"
          total={creditNote.total_amount}
          summaryText={`${creditNote.lines.length} line ${creditNote.lines.length === 1 ? "item" : "items"} · ${qtySummary.total} total qty`}
          subtotal={subtotal}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Return Disposition">
        <ErpDetailStatStrip
          className="border-t-0 pt-0"
          items={[
            {
              label: "Restock",
              value: (
                <span
                  className={
                    qtySummary.restock > 0
                      ? "text-[var(--tint-ink-mint)]"
                      : "text-muted"
                  }
                >
                  {qtySummary.restock}
                </span>
              ),
            },
            {
              label: "Quarantine",
              value: (
                <span
                  className={
                    qtySummary.damaged > 0
                      ? "text-[var(--tint-ink-amber)]"
                      : "text-muted"
                  }
                >
                  {qtySummary.damaged}
                </span>
              ),
            },
            {
              label: "Adjustment",
              value: (
                <span
                  className={
                    qtySummary.adjustment > 0 ? "text-ink" : "text-muted"
                  }
                >
                  {qtySummary.adjustment}
                </span>
              ),
            },
          ]}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildCreditNoteAuditEntries(creditNote)}
          timeline={creditNote.audit_timeline}
        />
      </ErpDetailRailSection>
    </ErpDetailRail>
  );
}
